import { serverSupabase } from '../utils/supabase.js';

export interface TaskLateJudgeSummary {
    mode: 'pg_cron_rpc' | 'express_fallback';
    organizationsProcessed: number;
    tasksEvaluated: number;
    penaltiesApplied: number;
    skippedHolidayOrgs: number;
    executedAt: string;
}

const EXEMPT_STATUSES = new Set([
    'DONE',
    'COMPLETED',
    'COMPLETE',
    'FINISHED',
    'FINAL',
    'PUBLISHED',
    'APPROVED',
    'APPROVE',
    'PASSED',
    'CANCELLED',
    'CANCELED',
    'WAITING'
]);

const LEAVE_TYPES = new Set(['SICK', 'VACATION', 'PERSONAL', 'EMERGENCY', 'UNPAID']);

function getBangkokDateYMD(date: Date = new Date()): string {
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Bangkok',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
    return formatter.format(date); // YYYY-MM-DD
}

function diffCalendarDays(laterYmd: string, earlierYmd: string): number {
    const a = new Date(`${laterYmd}T00:00:00Z`).getTime();
    const b = new Date(`${earlierYmd}T00:00:00Z`).getTime();
    return Math.floor((a - b) / (24 * 60 * 60 * 1000));
}

async function evaluateOrgOverdueTasksFallback(orgId: string, todayStr: string): Promise<{
    tasksEvaluated: number;
    penaltiesApplied: number;
    skippedHoliday: boolean;
}> {
    let tasksEvaluated = 0;
    let penaltiesApplied = 0;

    // 1. Load game configs
    const { data: cfgRows } = await serverSupabase
        .from('game_configs')
        .select('key, value')
        .in('key', ['AUTO_JUDGE_CONFIG', 'PENALTY_RATES']);

    const cfgMap = new Map<string, any>();
    (cfgRows || []).forEach((row: any) => cfgMap.set(row.key, row.value));

    const autoJudgeCfg = cfgMap.get('AUTO_JUDGE_CONFIG') || {};
    const penaltyRatesCfg = cfgMap.get('PENALTY_RATES') || {};

    const allowHolidayPenalty = Boolean(autoJudgeCfg.allow_holiday_penalty ?? false);
    const basePenalty = Math.max(0, Math.abs(Number(penaltyRatesCfg.HP_PENALTY_LATE ?? 5)));
    const lateMultiplier = Math.max(0, Math.abs(Number(penaltyRatesCfg.HP_PENALTY_LATE_MULTIPLIER ?? 2)));
    const coinPenaltyPerDay = Math.max(0, Math.abs(Number(penaltyRatesCfg.COIN_PENALTY_LATE_PER_DAY ?? 5)));

    // 2. Check org-scoped holiday / calendar exception
    if (!allowHolidayPenalty) {
        const { data: exRow } = await serverSupabase
            .from('calendar_exceptions')
            .select('type')
            .eq('org_id', orgId)
            .eq('date', todayStr)
            .maybeSingle();

        let isHoliday = false;
        if (exRow) {
            isHoliday = exRow.type === 'HOLIDAY';
        } else {
            const [, monthStr, dayStr] = todayStr.split('-');
            const { data: holRows } = await serverSupabase
                .from('annual_holidays')
                .select('id')
                .eq('org_id', orgId)
                .eq('is_active', true)
                .eq('day', Number(dayStr))
                .eq('month', Number(monthStr))
                .limit(1);
            isHoliday = Boolean(holRows && holRows.length > 0);
        }

        if (isHoliday) {
            return { tasksEvaluated: 0, penaltiesApplied: 0, skippedHoliday: true };
        }
    }

    // 3. Fetch overdue tasks for this org strictly filtered by org_id
    const { data: tasks, error: tasksErr } = await serverSupabase
        .from('tasks')
        .select('id, org_id, title, status, end_date, is_unscheduled, assignee_ids')
        .eq('org_id', orgId)
        .lt('end_date', `${todayStr}T00:00:00+07:00`);

    if (tasksErr || !tasks || tasks.length === 0) {
        return { tasksEvaluated: 0, penaltiesApplied: 0, skippedHoliday: false };
    }

    // 4. Preload active members & today's leaves for this org
    const [{ data: activeMembers }, { data: todayLeaves }] = await Promise.all([
        serverSupabase
            .from('organization_members')
            .select('user_id, profiles:user_id (id, level, xp, hp, max_hp, available_points, death_count, hp_depleted_at, is_approved, is_active, status)')
            .eq('org_id', orgId)
            .eq('status', 'ACTIVE'),
        serverSupabase
            .from('leave_requests')
            .select('user_id, type, status, start_date, end_date')
            .eq('org_id', orgId)
            .in('status', ['APPROVED', 'PENDING'])
            .lte('start_date', todayStr)
            .gte('end_date', todayStr)
    ]);

    const eligibleProfiles = new Map<string, any>();
    (activeMembers || []).forEach((m: any) => {
        const p = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
        if (
            p &&
            p.is_approved !== false &&
            p.is_active !== false &&
            (p.status || 'ACTIVE') !== 'DEATH'
        ) {
            eligibleProfiles.set(m.user_id, { ...p });
        }
    });

    const onLeaveUsers = new Set<string>();
    (todayLeaves || []).forEach((lr: any) => {
        if (lr.user_id && LEAVE_TYPES.has(lr.type)) {
            onLeaveUsers.add(lr.user_id);
        }
    });

    for (const task of tasks) {
        const normStatus = String(task.status || '').trim().toUpperCase();
        if (
            task.is_unscheduled ||
            EXEMPT_STATUSES.has(normStatus) ||
            !Array.isArray(task.assignee_ids) ||
            task.assignee_ids.length === 0
        ) {
            continue;
        }

        const deadlineYmd = getBangkokDateYMD(new Date(task.end_date));
        const daysLate = diffCalendarDays(todayStr, deadlineYmd);
        if (daysLate <= 0) continue;

        tasksEvaluated++;
        const progressiveHpDamage = basePenalty + daysLate * lateMultiplier;
        const taskLabel = String(task.title || '').trim() || 'งาน';
        const uniqueAssignees = Array.from(new Set(task.assignee_ids.filter(Boolean))) as string[];
        let taskHadPenalty = false;

        for (const memberId of uniqueAssignees) {
            const profile = eligibleProfiles.get(memberId);
            if (!profile || onLeaveUsers.has(memberId)) continue;

            const penaltyTag = `LATE:${String(task.id).slice(0, 8)}:${memberId.slice(0, 8)}:${todayStr}`;

            // Daily idempotency check
            const { data: existingLogs } = await serverSupabase
                .from('game_logs')
                .select('id, created_at, description')
                .eq('org_id', orgId)
                .eq('user_id', memberId)
                .eq('action_type', 'TASK_LATE')
                .eq('related_id', task.id)
                .order('created_at', { ascending: false })
                .limit(5);

            const alreadyPenalized = (existingLogs || []).some((log: any) => {
                const logYmd = log.created_at ? getBangkokDateYMD(new Date(log.created_at)) : '';
                return logYmd === todayStr || String(log.description || '').includes(penaltyTag);
            });
            if (alreadyPenalized) continue;

            const currentHp = Number(profile.hp ?? 100);
            let newHp = currentHp - progressiveHpDamage;
            if (profile.max_hp != null && newHp > Number(profile.max_hp)) {
                newHp = Number(profile.max_hp);
            }
            const newPoints = Math.max(0, Number(profile.available_points ?? 0) - coinPenaltyPerDay);
            const isDeath = currentHp > 0 && newHp <= 0;
            const nextDeathCount = isDeath ? Number(profile.death_count ?? 0) + 1 : Number(profile.death_count ?? 0);
            const nextDepletedAt = newHp <= 0 && !profile.hp_depleted_at ? new Date().toISOString() : profile.hp_depleted_at;

            // 1. Insert TASK_LATE penalty into game_logs FIRST so death triggers & snapshots include the fatal blow
            await serverSupabase.from('game_logs').insert({
                org_id: orgId,
                user_id: memberId,
                action_type: 'TASK_LATE',
                xp_change: 0,
                hp_change: -progressiveHpDamage,
                jp_change: -coinPenaltyPerDay,
                description: `โดนหักคะแนน! "${taskLabel}" ล่าช้า (ช้า ${daysLate} วัน) [${penaltyTag}]`,
                related_id: task.id
            });

            if (isDeath) {
                await serverSupabase.from('game_logs').insert({
                    org_id: orgId,
                    user_id: memberId,
                    action_type: 'LEVEL_DOWN',
                    xp_change: 0,
                    hp_change: 0,
                    jp_change: 0,
                    description: '💀 คุณพ่ายแพ้เนื่องจากค่าพลังชีวิต (HP) หมดลงจากบทลงโทษงานส่งล่าช้า'
                });
            }

            // 2. Update profile HP & death_count (fires PostgreSQL death snapshot trigger if installed)
            await serverSupabase
                .from('profiles')
                .update({
                    hp: newHp,
                    available_points: newPoints,
                    death_count: nextDeathCount,
                    hp_depleted_at: nextDepletedAt
                })
                .eq('id', memberId);

            // Sync in-memory profile snapshot for subsequent tasks in the same run
            profile.hp = newHp;
            profile.available_points = newPoints;
            profile.death_count = nextDeathCount;
            profile.hp_depleted_at = nextDepletedAt;

            // 3. Ensure hp_death_logs snapshot is recorded idempotently on death
            if (isDeath) {
                try {
                    const { data: prevDeathRow } = await serverSupabase
                        .from('hp_death_logs')
                        .select('created_at')
                        .eq('org_id', orgId)
                        .eq('user_id', memberId)
                        .lt('death_number', nextDeathCount)
                        .order('death_number', { ascending: false })
                        .limit(1)
                        .maybeSingle();

                    let penQuery = serverSupabase
                        .from('game_logs')
                        .select('action_type, hp_change, description, created_at')
                        .eq('org_id', orgId)
                        .eq('user_id', memberId)
                        .lt('hp_change', 0);

                    if (prevDeathRow?.created_at) {
                        penQuery = penQuery.gt('created_at', prevDeathRow.created_at);
                    }

                    const { data: penaltyRows } = await penQuery
                        .order('created_at', { ascending: false })
                        .limit(25);

                    const memberOverdueTasks = tasks
                        .filter((t: any) => {
                            const st = String(t.status || '').toUpperCase().trim();
                            return !EXEMPT_STATUSES.has(st) && Array.isArray(t.assignee_ids) && t.assignee_ids.includes(memberId);
                        })
                        .map((t: any) => ({
                            id: t.id,
                            title: t.title,
                            dueDate: t.end_date,
                            delayDays: Math.max(1, diffCalendarDays(todayStr, getBangkokDateYMD(new Date(t.end_date))))
                        }));

                    const snapshotData = {
                        overdueTasks: memberOverdueTasks,
                        recentPenalties: [...(penaltyRows || [])].reverse().map((l: any) => ({
                            actionType: l.action_type,
                            hpChange: l.hp_change,
                            description: l.description,
                            createdAt: l.created_at
                        })),
                        statsAtDeath: {
                            level: Number(profile.level ?? 1),
                            xp: Number(profile.xp ?? 0),
                            availablePoints: newPoints,
                            hp: newHp
                        }
                    };

                    const { data: existingDeath } = await serverSupabase
                        .from('hp_death_logs')
                        .select('id')
                        .eq('org_id', orgId)
                        .eq('user_id', memberId)
                        .eq('death_number', nextDeathCount)
                        .maybeSingle();

                    if (existingDeath?.id) {
                        await serverSupabase
                            .from('hp_death_logs')
                            .update({ snapshot_data: snapshotData })
                            .eq('id', existingDeath.id);
                    } else {
                        await serverSupabase
                            .from('hp_death_logs')
                            .insert({
                                org_id: orgId,
                                user_id: memberId,
                                death_number: nextDeathCount,
                                snapshot_data: snapshotData
                            });
                    }
                } catch (deathErr) {
                    console.error('[TaskLateJudge] Failed to snapshot hp_death_logs:', deathErr);
                }
            }

            await serverSupabase.from('notifications').insert({
                org_id: orgId,
                user_id: memberId,
                type: 'GAME_PENALTY',
                title: '📉 งานส่งล่าช้า',
                message: `งาน "${taskLabel}" เลยกำหนดส่งแล้ว ${daysLate} วัน (-${progressiveHpDamage} HP, -${coinPenaltyPerDay} JP)`,
                is_read: false,
                link_path: 'DASHBOARD',
                related_id: task.id,
                line_status: null
            });

            taskHadPenalty = true;
            penaltiesApplied++;
        }

        if (taskHadPenalty) {
            await serverSupabase
                .from('tasks')
                .update({
                    is_penalized: true,
                    last_penalized_at: new Date().toISOString()
                })
                .eq('id', task.id)
                .eq('org_id', orgId);
        }
    }

    return { tasksEvaluated, penaltiesApplied, skippedHoliday: false };
}

/**
 * Runs the multi-tenant overdue task penalty judge.
 * Prefers the Supabase PostgreSQL RPC (`task_late_penalty_cron`) as single source of truth,
 * and falls back cleanly to the org-scoped Express service if the SQL migration is not yet deployed.
 */
export async function runServerTaskLateJudge(targetOrgId: string | null = null): Promise<TaskLateJudgeSummary> {
    // 1. Try PostgreSQL RPC first
    try {
        const { data, error } = await serverSupabase.rpc('task_late_penalty_cron', {
            target_org_id: targetOrgId
        });

        if (!error && data) {
            return {
                mode: 'pg_cron_rpc',
                organizationsProcessed: Number((data as any).organizations_processed ?? 0),
                tasksEvaluated: Number((data as any).tasks_evaluated ?? 0),
                penaltiesApplied: Number((data as any).penalties_applied ?? 0),
                skippedHolidayOrgs: Number((data as any).skipped_holiday_orgs ?? 0),
                executedAt: String((data as any).executed_at || new Date().toISOString())
            };
        }

        // Only fall back when the RPC function doesn't exist yet; rethrow unexpected DB errors
        if (error && error.code !== 'PGRST202' && error.code !== '42883') {
            console.warn('[TaskLateJudgeService] RPC returned error, falling back to Express evaluator:', error.message);
        }
    } catch (rpcErr: any) {
        console.warn('[TaskLateJudgeService] RPC invocation failed, falling back to Express evaluator:', rpcErr?.message);
    }

    // 2. Org-scoped Express fallback
    const todayStr = getBangkokDateYMD();
    let orgIds: string[] = [];

    if (targetOrgId) {
        orgIds = [targetOrgId];
    } else {
        const { data: orgs } = await serverSupabase
            .from('organizations')
            .select('id, subscription_status, expires_at')
            .eq('is_active', true);

        const nowMs = Date.now();
        orgIds = (orgs || [])
            .filter((o: any) => {
                const sub = o.subscription_status || 'ACTIVE';
                const statusOk = ['TRIAL', 'ACTIVE', 'GRACE_PERIOD'].includes(sub);
                const notExpired = !o.expires_at || new Date(o.expires_at).getTime() > nowMs;
                return statusOk && notExpired;
            })
            .map((o: any) => o.id);
    }

    let totalTasks = 0;
    let totalPenalties = 0;
    let skippedHolidayOrgs = 0;

    for (const orgId of orgIds) {
        const res = await evaluateOrgOverdueTasksFallback(orgId, todayStr);
        totalTasks += res.tasksEvaluated;
        totalPenalties += res.penaltiesApplied;
        if (res.skippedHoliday) skippedHolidayOrgs++;
    }

    return {
        mode: 'express_fallback',
        organizationsProcessed: orgIds.length,
        tasksEvaluated: totalTasks,
        penaltiesApplied: totalPenalties,
        skippedHolidayOrgs,
        executedAt: new Date().toISOString()
    };
}
