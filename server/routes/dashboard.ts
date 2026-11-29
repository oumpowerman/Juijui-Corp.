import express from 'express';
import { isSameMonth, isAfter, addDays, isPast, isToday, isBefore } from 'date-fns';
import { serverSupabase, isTaskCompletedServer, mapDbToTaskServer } from '../utils/supabase.js';
import { resolveRequestOrgId } from '../utils/tenantContext.js';

const router = express.Router();

// Cache column existence to prevent repeated 42703 error logs if org_id migration has not been applied to dashboard_configs yet
let hasDashboardConfigOrgId = true;

router.get('/api/dashboard/stats', async (req, res) => {
    const timeRange = (req.query.timeRange as string) || 'LAST_30';
    const customDays = parseInt(req.query.customDays as string) || 7;
    const viewScope = (req.query.viewScope as string) || 'ALL';
    const userId = req.query.userId as string;

    try {
        const today = new Date();
        const activeOrgId = await resolveRequestOrgId(req, userId);

        // 1. Fetch configurations (SQL-level tenant filter with cached fallback)
        let configQuery = serverSupabase
            .from('dashboard_configs')
            .select('*')
            .order('sort_order', { ascending: true });

        if (activeOrgId && hasDashboardConfigOrgId) {
            configQuery = configQuery.eq('org_id', activeOrgId);
        }

        let { data: configs, error: configError } = await configQuery;
        if (configError && activeOrgId && hasDashboardConfigOrgId) {
            if (configError.code === '42703' || configError.message?.includes('org_id')) {
                hasDashboardConfigOrgId = false;
            }
            const fallbackConfigs = await serverSupabase
                .from('dashboard_configs')
                .select('*')
                .order('sort_order', { ascending: true });
            if (fallbackConfigs.error) throw fallbackConfigs.error;
            configs = fallbackConfigs.data;
        } else if (configError) {
            throw configError;
        }

        // Compute SQL cutoff date when timeRange !== 'ALL' to prevent full-table scans
        let cutoffIso: string | null = null;
        if (timeRange === 'THIS_MONTH') {
            cutoffIso = new Date(today.getFullYear(), today.getMonth(), 1).toISOString();
        } else if (timeRange === 'LAST_30') {
            cutoffIso = addDays(today, -30).toISOString();
        } else if (timeRange === 'LAST_90') {
            cutoffIso = addDays(today, -90).toISOString();
        } else if (timeRange === 'CUSTOM') {
            cutoffIso = addDays(today, -customDays).toISOString();
        }

        // 2. Fetch contents with SQL-level .eq('org_id', activeOrgId) and date filter
        let contentsQuery = serverSupabase
            .from('contents')
            .select(`
                id, org_id, title, status, pillar, category, content_formats, tags,
                start_date, end_date, channel_id, created_at, updated_at, is_unscheduled, scheduled_time,
                target_platform, assignee_ids, idea_owner_ids, editor_ids, shoot_trip_id,
                shoot_date, is_in_shoot_queue, is_soft_finished
            `);

        if (activeOrgId) {
            contentsQuery = contentsQuery.eq('org_id', activeOrgId);
        }
        if (cutoffIso) {
            contentsQuery = contentsQuery.or(`end_date.gte.${cutoffIso},status.neq.DONE`);
        }
        contentsQuery = contentsQuery.order('end_date', { ascending: false }).limit(1500);

        const { data: contents, error: contentError } = await contentsQuery;

        // Fallback if org_id column does not exist yet
        let resolvedContents = contents;
        if (contentError) {
            let fbContentsQuery = serverSupabase
                .from('contents')
                .select(`
                    id, title, status, pillar, category, content_formats, tags,
                    start_date, end_date, channel_id, created_at, updated_at, is_unscheduled, scheduled_time,
                    target_platform, assignee_ids, idea_owner_ids, editor_ids, shoot_trip_id,
                    shoot_date, is_in_shoot_queue, is_soft_finished
                `);
            if (cutoffIso) {
                fbContentsQuery = fbContentsQuery.or(`end_date.gte.${cutoffIso},status.neq.DONE`);
            }
            const { data: fallbackContents, error: fbContentErr } = await fbContentsQuery.order('end_date', { ascending: false }).limit(1500);
            if (fbContentErr) throw fbContentErr;
            resolvedContents = fallbackContents;
        }

        // 3. Fetch tasks with SQL-level .eq('org_id', activeOrgId) and date filter
        let tasksQuery = serverSupabase
            .from('tasks')
            .select(`
                id, org_id, title, status, priority, start_date, end_date, created_at, updated_at, 
                assignee_ids, content_id, show_on_board, target_position, roadmap_id, 
                difficulty, assignee_type, estimated_hours, scheduled_time
            `);

        if (activeOrgId) {
            tasksQuery = tasksQuery.eq('org_id', activeOrgId);
        }
        if (cutoffIso) {
            tasksQuery = tasksQuery.or(`end_date.gte.${cutoffIso},status.neq.DONE`);
        }
        tasksQuery = tasksQuery.order('end_date', { ascending: false }).limit(1500);

        const { data: dbTasks, error: dbTasksError } = await tasksQuery;

        let resolvedTasks = dbTasks;
        if (dbTasksError) {
            let fbTasksQuery = serverSupabase
                .from('tasks')
                .select(`
                    id, title, status, priority, start_date, end_date, created_at, updated_at, 
                    assignee_ids, content_id, show_on_board, target_position, roadmap_id, 
                    difficulty, assignee_type, estimated_hours, scheduled_time
                `);
            if (cutoffIso) {
                fbTasksQuery = fbTasksQuery.or(`end_date.gte.${cutoffIso},status.neq.DONE`);
            }
            const { data: fallbackTasks, error: fbTasksErr } = await fbTasksQuery.order('end_date', { ascending: false }).limit(1500);
            if (fbTasksErr) throw fbTasksErr;
            resolvedTasks = fallbackTasks;
        }

        // Combine into unified Task model, strictly filtering by activeOrgId when org_id is present
        const combined: any[] = [];

        if (resolvedContents) {
            resolvedContents.forEach((d: any) => {
                if (activeOrgId && d.org_id && d.org_id !== activeOrgId) return;
                combined.push(mapDbToTaskServer(d, 'CONTENT'));
            });
        }

        if (resolvedTasks) {
            resolvedTasks.forEach((d: any) => {
                if (activeOrgId && d.org_id && d.org_id !== activeOrgId) return;
                combined.push(mapDbToTaskServer(d, 'TASK'));
            });
        }

        // Apply global filtering logic (same as useDashboardStats.ts)
        const checkDateInRange = (dateVal: any) => {
            if (!dateVal) return false;
            const date = new Date(dateVal);
            switch (timeRange) {
                case 'THIS_MONTH': return isSameMonth(date, today);
                case 'LAST_30': return isAfter(date, addDays(today, -30));
                case 'LAST_90': return isAfter(date, addDays(today, -90));
                case 'CUSTOM': return isAfter(date, addDays(today, -customDays));
                case 'ALL': return true;
                default: return true;
            }
        };

        const filtered = combined.filter((t: any) => {
            const isDone = isTaskCompletedServer(t.status);

            // 0. Exclude Stock Items from general stats (unless Done)
            if (t.isUnscheduled && !isDone) {
                return false;
            }

            // 1. Scope Filter (Me vs All)
            if (viewScope === 'ME' && userId) {
                const isAssignee = t.assigneeIds?.includes(userId);
                const isOwner = t.ideaOwnerIds?.includes(userId);
                const isEditor = t.editorIds?.includes(userId);
                if (!isAssignee && !isOwner && !isEditor) return false;
            }

            // 2. Time Range Filter
            if (timeRange === 'ALL') return true;
            if (!t.endDate) return false;

            const endDateObj = new Date(t.endDate);
            const isInRange = checkDateInRange(endDateObj);

            if (isDone) {
                return isInRange;
            } else {
                return isInRange || isBefore(endDateObj, today);
            }
        });

        // 4. Calculate Card Stats matching each dashboard config
        const cardStats = (configs || []).map((config: any) => {
            const statusKeys: string[] = config.status_keys || [];
            const filterType = config.filter_type || 'STATUS';

            const matchingTasks = filtered.filter((t: any) => {
                if (filterType === 'STATUS') {
                    return statusKeys.includes(t.status || '');
                }
                else if (filterType === 'FORMAT') {
                    const formats = t.contentFormats || [];
                    return statusKeys.some(key => formats.includes(key));
                }
                else if (filterType === 'PILLAR') {
                    return statusKeys.includes(t.pillar || '');
                }
                else if (filterType === 'CATEGORY') {
                    return statusKeys.includes(t.category || '');
                }
                return false;
            });

            // Urgent Count for this card config
            const urgentCount = matchingTasks.filter((t: any) => {
                const isDone = isTaskCompletedServer(t.status);
                if (isDone || t.isUnscheduled || !t.endDate) return false;

                const endDateObj = new Date(t.endDate);
                const isOverdue = isPast(endDateObj) && !isToday(endDateObj);
                const isDueSoon = isToday(endDateObj) || isBefore(endDateObj, addDays(new Date(), 1));

                return isOverdue || isDueSoon;
            }).length;

            return {
                id: config.id,
                key: config.key,
                label: config.label,
                icon: config.icon,
                colorTheme: config.color_theme,
                statusKeys: statusKeys,
                filterType: filterType,
                sortOrder: config.sort_order,
                count: matchingTasks.length,
                urgentCount: urgentCount,
                tasks: matchingTasks
            };
        });

        const totalFilteredTasks = filtered.length;
        const doneTasksCount = filtered.filter((t: any) => isTaskCompletedServer(t.status)).length;
        const progressPercentage = totalFilteredTasks > 0 ? Math.round((doneTasksCount / totalFilteredTasks) * 100) : 0;

        const chartData = cardStats.map((stat: any) => ({
            name: stat.label,
            value: stat.count,
            colorTheme: stat.colorTheme || 'blue'
        })).filter((d: any) => d.value > 0);

        res.json({
            success: true,
            cardStats,
            chartData,
            totalFilteredTasks,
            progressPercentage
        });

    } catch (err: any) {
        console.error('Server-side dashboard stats failed:', err);
        res.status(500).json({ success: false, error: err.message || 'Failed to aggregate dashboard stats' });
    }
});

export default router;
