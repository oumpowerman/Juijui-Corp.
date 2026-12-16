
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { addMonths, addDays, differenceInCalendarDays, endOfMonth, endOfWeek, isSameDay } from 'date-fns';
import { supabase } from '../lib/supabase';
import { getActiveOrgIdSync } from '../lib/tenantStorage';
import { useToast } from '../context/ToastContext';
import { Task, ChipConfig, FilterType } from '../types';
import { startCalendarDrag, resolveCalendarDragPayload, clearCalendarDrag } from '../utils/calendarDragStore';

interface UseCalendarProps {
    tasks: Task[];
    userId?: string;
    onMoveTask: (task: Task) => void;
    onDuplicateTask?: (sourceTask: Task, startDate: Date, endDate: Date) => void;
}

export const useCalendar = ({ tasks, userId, onMoveTask, onDuplicateTask }: UseCalendarProps) => {
    // --- Navigation State ---
    const [currentDate, setCurrentDate] = useState(new Date());
    const [isExpanded, setIsExpanded] = useState(false);

    // --- Filter State ---
    const [viewMode, setViewMode] = useState<'CONTENT' | 'TASK' | 'PLAN'>('CONTENT');
    const [showPlanOverlay, setShowPlanOverlay] = useState<boolean>(() => {
        try {
            const saved = localStorage.getItem('calendar_plan_overlay');
            return saved !== null ? saved === 'true' : true; // Default ON
        } catch {
            return true;
        }
    });

    const togglePlanOverlay = useCallback(() => {
        setShowPlanOverlay(prev => {
            const next = !prev;
            try {
                localStorage.setItem('calendar_plan_overlay', String(next));
            } catch {}
            return next;
        });
    }, []);

    const [filterChannelId, setFilterChannelId] = useState<string>('ALL');
    
    const [activeChipIds, setActiveChipIds] = useState<string[]>([]);
    
    const [customChips, setCustomChips] = useState<ChipConfig[]>([]);

    const { showToast } = useToast();
    const [activeOrgId, setActiveOrgId] = useState<string>(() => getActiveOrgIdSync());
    const hasOrgIdColumnRef = useRef<boolean>(true);
    const customChipsRef = useRef<ChipConfig[]>([]);

    const getShowFiltersStorageKey = useCallback((uid?: string) => {
        return uid ? `calendar_show_filters_${uid}` : 'calendar_show_filters';
    }, []);

    const [showFilters, setShowFilters] = useState<boolean>(() => {
        try {
            const key = userId ? `calendar_show_filters_${userId}` : 'calendar_show_filters';
            const saved = localStorage.getItem(key) ?? localStorage.getItem('calendar_show_filters');
            return saved === 'true';
        } catch {
            return false;
        }
    });

    // Re-sync persisted toolbar visibility if userId resolves after initial mount
    useEffect(() => {
        if (!userId) return;
        try {
            const saved = localStorage.getItem(getShowFiltersStorageKey(userId));
            if (saved !== null) {
                setShowFilters(saved === 'true');
            }
        } catch {}
    }, [userId, getShowFiltersStorageKey]);

    const [dragOverDate, setDragOverDate] = useState<Date | null>(null);
    const [isManageModalOpen, setIsManageModalOpen] = useState(false);

    useEffect(() => {
        customChipsRef.current = customChips;
    }, [customChips]);

    // Listen to workspace switches so pinned filters stay isolated per organization
    useEffect(() => {
        const handleWorkspaceSwitch = (e: Event) => {
            const customEvent = e as CustomEvent<{ orgId?: string }>;
            const nextOrgId = customEvent.detail?.orgId || getActiveOrgIdSync();
            setActiveOrgId(nextOrgId);
            setActiveChipIds([]);
            setCustomChips([]);
        };
        window.addEventListener('org-workspace-switched', handleWorkspaceSwitch);
        return () => window.removeEventListener('org-workspace-switched', handleWorkspaceSwitch);
    }, []);

    const buildScopedChipId = useCallback((rawId: string, uid: string, orgId: string): string => {
        const suffix = `_${uid}_${orgId}`;
        if (rawId.endsWith(suffix)) return rawId;
        // Strip legacy trailing userId suffix if present before appending full userId+orgId scope
        const withoutUser = rawId.endsWith(`_${uid}`) ? rawId.slice(0, -(`_${uid}`.length)) : rawId;
        return `${withoutUser}${suffix}`;
    }, []);

    const isChipForActiveOrg = useCallback((row: Record<string, unknown>, orgId: string, uid: string): boolean => {
        if (typeof row.org_id === 'string' && row.org_id.length > 0) {
            return row.org_id === orgId;
        }
        const rowId = typeof row.id === 'string' ? row.id : '';
        const userToken = `_${uid}_`;
        const idx = rowId.lastIndexOf(userToken);
        if (idx !== -1) {
            const embeddedOrgId = rowId.slice(idx + userToken.length);
            return embeddedOrgId === orgId;
        }
        // Legacy rows without org scope stay visible until replaced or removed
        return true;
    }, []);

    // --- Fetch Custom Chips from DB ---
    const fetchCustomChips = useCallback(async () => {
        if (!userId) return;
        const currentOrgId = activeOrgId || getActiveOrgIdSync();

        try {
            let query = supabase
                .from('smart_filters')
                .select('*')
                .eq('user_id', userId);

            if (hasOrgIdColumnRef.current && currentOrgId) {
                query = query.eq('org_id', currentOrgId);
            }

            let { data, error } = await query.order('created_at', { ascending: true });

            // Graceful fallback if smart_filters.org_id column hasn't been migrated yet
            if (error && (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('org_id'))) {
                hasOrgIdColumnRef.current = false;
                const fallback = await supabase
                    .from('smart_filters')
                    .select('*')
                    .eq('user_id', userId)
                    .order('created_at', { ascending: true });
                data = fallback.data;
                error = fallback.error;
            }

            if (error) throw error;

            if (!data || data.length === 0) {
                setCustomChips([]);
                return;
            }

            const dbChips: ChipConfig[] = data
                .filter((d) => isChipForActiveOrg(d as Record<string, unknown>, currentOrgId, userId))
                .map((d) => ({
                    id: d.id,
                    label: d.label,
                    type: d.type as FilterType,
                    value: d.value,
                    colorTheme: d.color_theme,
                    scope: d.scope,
                    mode: d.mode
                }));

            setCustomChips(dbChips);
        } catch (err) {
            console.error('Failed to fetch smart filters:', err);
        }
    }, [userId, activeOrgId, isChipForActiveOrg]);

    useEffect(() => {
        fetchCustomChips();
    }, [fetchCustomChips]);

    useEffect(() => {
        setActiveChipIds([]);
    }, [viewMode]);

    const toggleFilters = useCallback(() => {
        setShowFilters((prev) => {
            const next = !prev;
            try {
                localStorage.setItem(getShowFiltersStorageKey(userId), String(next));
                localStorage.setItem('calendar_show_filters', String(next));
            } catch {}
            return next;
        });
    }, [userId, getShowFiltersStorageKey]);

    const nextMonth = useCallback(() => setCurrentDate(prev => addMonths(prev, 1)), []);
    const prevMonth = useCallback(() => setCurrentDate(prev => addMonths(prev, -1)), []);
    const nextWeek = useCallback(() => setCurrentDate(prev => {
        const next = new Date(prev);
        next.setDate(next.getDate() + 7);
        return next;
    }), []);
    const prevWeek = useCallback(() => setCurrentDate(prev => {
        const prevDate = new Date(prev);
        prevDate.setDate(prevDate.getDate() - 7);
        return prevDate;
    }), []);
    const goToToday = useCallback(() => setCurrentDate(new Date()), []);

    const getStartOfWeek = useCallback((d: Date) => {
        const date = new Date(d);
        const day = date.getDay();
        const diff = date.getDate() - day; 
        date.setDate(diff);
        date.setHours(0,0,0,0);
        return date;
    }, []);

    const { startDate, endDate } = useMemo(() => {
        const monthStart = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
        const monthEnd = endOfMonth(monthStart);
        return {
            startDate: getStartOfWeek(monthStart),
            endDate: endOfWeek(monthEnd, { weekStartsOn: 0 })
        };
    }, [currentDate.getFullYear(), currentDate.getMonth(), getStartOfWeek]);

    // Helper: Check if task matches chip criteria
    const checkMatch = (t: Task, chip: ChipConfig) => {
        switch (chip.type) {
            case 'CHANNEL': return t.channelId === chip.value;
            case 'FORMAT': {
                const formats = t.contentFormats || [];
                return formats.includes(chip.value);
            }
            case 'STATUS': return t.status === chip.value;
            case 'PILLAR': return t.pillar === chip.value;
            case 'CATEGORY': return t.category === chip.value;
            case 'ASSIGNEE': return t.assigneeIds?.includes(chip.value);
            default: return false;
        }
    };

    // Memoize Filter Logic with Exclusion Support
    const filterTasks = useCallback((tasksToFilter: Task[]) => {
        let filtered = tasksToFilter.filter(t => {
            if (viewMode === 'CONTENT') {
                if (t.type === 'CONTENT') return true;
                if (showPlanOverlay && t.type === 'PLAN') {
                    // Privacy check: If user is logged in, check assigneeIds
                    if (userId && t.assigneeIds && t.assigneeIds.length > 0) {
                        return t.assigneeIds.includes(userId);
                    }
                    return true;
                }
                return false;
            }
            if (viewMode === 'PLAN') {
                if (t.type !== 'PLAN') return false;
                // Privacy / Visibility: If user is logged in, show only plans assigned to or created by them
                if (userId && t.assigneeIds && t.assigneeIds.length > 0) {
                    return t.assigneeIds.includes(userId);
                }
                return true;
            }
            // In TASK Mode
            if (t.type === 'TASK') return true;
            if (showPlanOverlay && t.type === 'PLAN') {
                if (userId && t.assigneeIds && t.assigneeIds.length > 0) {
                    return t.assigneeIds.includes(userId);
                }
                return true;
            }
            return false;
        });

        if (activeChipIds.length > 0 && Array.isArray(customChips)) {
            // Get all active chip objects
            const activeChips = customChips.filter(c => activeChipIds.includes(c.id));
            
            // Separate into Include and Exclude lists
            const excludeChips = activeChips.filter(c => c.mode === 'EXCLUDE');
            const includeChips = activeChips.filter(c => c.mode !== 'EXCLUDE'); // Default to INCLUDE if undefined

            filtered = filtered.filter(t => {
                // 1. Exclusion Logic: If matches ANY exclude chip -> HIDE IT
                if (excludeChips.length > 0) {
                    const shouldExclude = excludeChips.some(chip => checkMatch(t, chip));
                    if (shouldExclude) return false;
                }

                // 2. Inclusion Logic: If there are include chips, MUST match AT LEAST ONE
                if (includeChips.length > 0) {
                    const isIncluded = includeChips.some(chip => checkMatch(t, chip));
                    if (!isIncluded && t.type !== 'PLAN') return false;
                }

                return true;
            });
        }
        return filtered;
    }, [viewMode, showPlanOverlay, activeChipIds, customChips, userId]);

    const getTasksForDay = useCallback((day: Date) => {
        return tasks.filter(task => {
            if (task.isUnscheduled) return false;

            const isMatchingPlan = (t: Task) => {
                if (userId && t.assigneeIds && t.assigneeIds.length > 0 && !t.assigneeIds.includes(userId)) {
                    return false;
                }

                if (t.isMonthlyRecurring || t.recurrence === 'MONTHLY') {
                    const dayNum = day.getDate();
                    const sDay = t.routineStartDay !== undefined 
                        ? t.routineStartDay 
                        : (t.startDate ? new Date(t.startDate).getDate() : dayNum);
                    const eDay = t.routineEndDay !== undefined 
                        ? t.routineEndDay 
                        : (t.endDate ? new Date(t.endDate).getDate() : sDay);
                    
                    if (sDay <= eDay) {
                        return dayNum >= sDay && dayNum <= eDay;
                    } else {
                        // Wraps around month boundary
                        return dayNum >= sDay || dayNum <= eDay;
                    }
                }

                // One-time date range
                if (t.startDate && t.endDate) {
                    const tStart = new Date(t.startDate);
                    tStart.setHours(0, 0, 0, 0);
                    const tEnd = new Date(t.endDate);
                    tEnd.setHours(23, 59, 59, 999);
                    const d = new Date(day);
                    d.setHours(12, 0, 0, 0);
                    return d >= tStart && d <= tEnd;
                }

                if (t.endDate) return isSameDay(day, new Date(t.endDate));
                if (t.startDate) return isSameDay(day, new Date(t.startDate));
                return false;
            };

            const isMatchingTask = (t: Task) => {
                if (t.startDate && t.endDate) {
                    const tStart = new Date(t.startDate);
                    tStart.setHours(0, 0, 0, 0);
                    const tEnd = new Date(t.endDate);
                    tEnd.setHours(23, 59, 59, 999);
                    const d = new Date(day);
                    d.setHours(12, 0, 0, 0);
                    return d >= tStart && d <= tEnd;
                }
                if (t.endDate) return isSameDay(day, new Date(t.endDate));
                if (t.startDate) return isSameDay(day, new Date(t.startDate));
                return false;
            };
            
            if (viewMode === 'CONTENT') {
                if (task.type === 'CONTENT') {
                    return isSameDay(day, new Date(task.endDate));
                }
                if (showPlanOverlay && task.type === 'PLAN') {
                    return isMatchingPlan(task);
                }
                return false;
            }

            // In PLAN Mode: Support monthly recurring routines and multi-day spans
            if (viewMode === 'PLAN') {
                if (task.type !== 'PLAN') return false;
                return isMatchingPlan(task);
            }

            // In TASK Mode: calculate date range [startDate, endDate]
            if (task.type === 'TASK') {
                return isMatchingTask(task);
            }
            if (showPlanOverlay && task.type === 'PLAN') {
                return isMatchingPlan(task);
            }

            return false;
        });
    }, [tasks, viewMode, showPlanOverlay, userId]);

    const saveChip = useCallback(async (chip: ChipConfig): Promise<boolean> => {
        if (!userId) return false;
        const currentOrgId = activeOrgId || getActiveOrgIdSync();

        // Reuse existing chip ID if user already has a matching pin (e.g., legacy ID), otherwise scope by userId + orgId
        const previousChips = Array.isArray(customChipsRef.current) ? customChipsRef.current : [];
        const existingMatch = previousChips.find(
            (c) =>
                c.id === chip.id ||
                (c.type === chip.type &&
                    c.value === chip.value &&
                    (c.scope || 'CONTENT') === (chip.scope || 'CONTENT'))
        );

        const scopedId = existingMatch
            ? existingMatch.id
            : buildScopedChipId(chip.id, userId, currentOrgId);

        const scopedChip: ChipConfig = {
            ...chip,
            id: scopedId,
            scope: chip.scope || 'CONTENT',
            mode: chip.mode || 'INCLUDE'
        };

        // Optimistic update
        setCustomChips((prev) => {
            const current = Array.isArray(prev) ? prev : [];
            if (current.some((c) => c.id === scopedChip.id)) {
                return current.map((c) => (c.id === scopedChip.id ? scopedChip : c));
            }
            return [...current, scopedChip];
        });

        try {
            const basePayload = {
                id: scopedChip.id,
                user_id: userId,
                label: scopedChip.label,
                type: scopedChip.type,
                value: scopedChip.value,
                color_theme: scopedChip.colorTheme,
                scope: scopedChip.scope || 'CONTENT',
                mode: scopedChip.mode || 'INCLUDE'
            };

            const payloadWithOrg = hasOrgIdColumnRef.current && currentOrgId
                ? { ...basePayload, org_id: currentOrgId }
                : basePayload;

            let { error } = await supabase
                .from('smart_filters')
                .upsert(payloadWithOrg, { onConflict: 'id' })
                .select('id')
                .single();

            if (error && (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('org_id'))) {
                hasOrgIdColumnRef.current = false;
                const fallback = await supabase
                    .from('smart_filters')
                    .upsert(basePayload, { onConflict: 'id' })
                    .select('id')
                    .single();
                error = fallback.error;
            }

            if (error) throw error;
            return true;
        } catch (err) {
            console.error('Failed to save smart filter:', err);
            setCustomChips(previousChips);
            showToast(`ไม่สามารถบันทึกการปักหมุด "${chip.label}" ได้ กรุณาลองใหม่`, 'error');
            return false;
        }
    }, [userId, activeOrgId, buildScopedChipId, showToast]);

    const deleteChip = useCallback(async (id: string): Promise<boolean> => {
        if (!userId) return false;
        const currentOrgId = activeOrgId || getActiveOrgIdSync();
        const previousChips = Array.isArray(customChipsRef.current) ? customChipsRef.current : [];
        const previousActiveIds = [...activeChipIds];

        // Optimistic update
        setCustomChips((prev) => (Array.isArray(prev) ? prev : []).filter((c) => c.id !== id));
        setActiveChipIds((prev) => prev.filter((cId) => cId !== id));

        try {
            let query = supabase
                .from('smart_filters')
                .delete()
                .eq('id', id)
                .eq('user_id', userId);

            if (hasOrgIdColumnRef.current && currentOrgId) {
                query = query.eq('org_id', currentOrgId);
            }

            let { error } = await query;

            if (error && (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('org_id'))) {
                hasOrgIdColumnRef.current = false;
                const fallback = await supabase
                    .from('smart_filters')
                    .delete()
                    .eq('id', id)
                    .eq('user_id', userId);
                error = fallback.error;
            }

            if (error) throw error;
            return true;
        } catch (err) {
            console.error('Failed to delete smart filter:', err);
            setCustomChips(previousChips);
            setActiveChipIds(previousActiveIds);
            showToast('ไม่สามารถถอนการปักหมุดได้ กรุณาลองใหม่', 'error');
            return false;
        }
    }, [userId, activeOrgId, activeChipIds, showToast]);

    const toggleChip = (id: string) => {
        if (id === 'ALL') {
            setActiveChipIds([]);
        } else {
            setActiveChipIds(prev => 
                prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
            );
        }
    };

    const isAltDraggingRef = useRef<boolean>(false);

    // --- Global dragend listener to completely clear stuck drag highlights ---
    useEffect(() => {
        const handleGlobalDragEnd = () => {
            setDragOverDate(null);
            isAltDraggingRef.current = false;
            clearCalendarDrag();
        };
        window.addEventListener('dragend', handleGlobalDragEnd);
        return () => {
            window.removeEventListener('dragend', handleGlobalDragEnd);
        };
    }, []);

    // Memoize Drag Handlers
    const handleDragStart = useCallback((e: React.DragEvent, taskId: string) => {
        isAltDraggingRef.current = e.altKey;

        const task = tasks.find(t => t.id === taskId);
        const workboxData = task
            ? {
                title: task.title,
                type: task.type,
                content_id: task.id,
            }
            : undefined;

        startCalendarDrag(e, {
            taskId,
            source: 'CALENDAR',
            task,
            workboxData,
        });
    }, [tasks]);

    const handleDragOver = useCallback((e: React.DragEvent, day: Date) => {
        e.preventDefault();
        isAltDraggingRef.current = e.altKey;
        try {
            e.dataTransfer.dropEffect = e.altKey ? "copy" : "move";
        } catch {
            // Ignore browser restrictions on dropEffect
        }
        // Optimized: Only update state if date actually changes
        setDragOverDate(prev => (!prev || !isSameDay(day, prev)) ? day : prev);
    }, []);

    const handleDrop = useCallback((e: React.DragEvent, targetDate: Date) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOverDate(null);
        const isAltDuplicate = e.altKey || isAltDraggingRef.current;
        isAltDraggingRef.current = false;

        const { taskId, task: fallbackTask } = resolveCalendarDragPayload(e);
        clearCalendarDrag();
        if (!taskId) return;

        const taskToMove = tasks.find(t => t.id === taskId) || fallbackTask;
        if (!taskToMove || !taskToMove.id) return;

        const origStart = taskToMove.startDate instanceof Date
            ? taskToMove.startDate
            : new Date(taskToMove.startDate || taskToMove.endDate || targetDate);
        const origEnd = taskToMove.endDate instanceof Date
            ? taskToMove.endDate
            : new Date(taskToMove.endDate || taskToMove.startDate || targetDate);

        const isContent = taskToMove.type === 'CONTENT';
        const isMonthlyRoutinePlan =
            taskToMove.type === 'PLAN' &&
            (Boolean(taskToMove.isMonthlyRecurring) || taskToMove.recurrence === 'MONTHLY');

        let newStartDate: Date;
        let newEndDate: Date;
        let routineFields: Partial<Task> = {};
        let isDifferentDate = false;

        if (isContent) {
            // CONTENT items are always single-day on their scheduled release/due date
            newStartDate = new Date(targetDate);
            newEndDate = new Date(targetDate);
            isDifferentDate = !isSameDay(origStart, newStartDate) || !isSameDay(origEnd, newEndDate);
        } else if (isMonthlyRoutinePlan) {
            // Monthly recurring PLAN: preserve day-of-month span and update routineStartDay / routineEndDay
            const origRoutineStart =
                taskToMove.routineStartDay !== undefined ? taskToMove.routineStartDay : origStart.getDate();
            const origRoutineEnd =
                taskToMove.routineEndDay !== undefined ? taskToMove.routineEndDay : origEnd.getDate();
            const spanDays =
                origRoutineEnd >= origRoutineStart
                    ? origRoutineEnd - origRoutineStart
                    : Math.max(0, differenceInCalendarDays(origEnd, origStart));

            const newRoutineStartDay = targetDate.getDate();
            const newRoutineEndDay = Math.min(31, newRoutineStartDay + spanDays);
            const lastDayInTargetMonth = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0).getDate();

            newStartDate = new Date(
                targetDate.getFullYear(),
                targetDate.getMonth(),
                Math.min(newRoutineStartDay, lastDayInTargetMonth),
                0,
                0,
                0
            );
            newEndDate = new Date(
                targetDate.getFullYear(),
                targetDate.getMonth(),
                Math.min(newRoutineEndDay, lastDayInTargetMonth),
                23,
                59,
                59,
                999
            );

            routineFields = {
                routineStartDay: newRoutineStartDay,
                routineEndDay: newRoutineEndDay,
            };

            isDifferentDate =
                origRoutineStart !== newRoutineStartDay ||
                origRoutineEnd !== newRoutineEndDay ||
                !isSameDay(origStart, newStartDate) ||
                !isSameDay(origEnd, newEndDate);
        } else {
            // Standard TASK or one-time PLAN: preserve multi-day duration
            const durationDays = Math.max(0, differenceInCalendarDays(origEnd, origStart));
            newStartDate = new Date(targetDate);
            newEndDate = durationDays > 0 ? addDays(targetDate, durationDays) : new Date(targetDate);
            isDifferentDate = !isSameDay(origStart, newStartDate) || !isSameDay(origEnd, newEndDate);
        }

        // 1. ALT + DRAG: Trigger Quick Duplicate Modal (supports same day or different day, excludes PLAN)
        if (isAltDuplicate && onDuplicateTask && taskToMove.type !== 'PLAN') {
            onDuplicateTask(taskToMove, newStartDate, newEndDate);
            return;
        }

        // 2. STANDARD DRAG: Move task if date changed or was unscheduled (Stock)
        const wasUnscheduled = taskToMove.isUnscheduled;
        if (isDifferentDate || wasUnscheduled) {
            const updatedTask: Task = {
                ...taskToMove,
                ...routineFields,
                startDate: newStartDate,
                endDate: newEndDate,
                isUnscheduled: false, // IMPORTANT: Always schedule it upon drop
                ...(taskToMove.type !== 'PLAN'
                    ? { _patchFields: ['startDate', 'endDate', 'isUnscheduled'] }
                    : {}),
            };
            onMoveTask(updatedTask);
        }
    }, [tasks, onMoveTask, onDuplicateTask]);

    return {
        currentDate,
        setCurrentDate,
        viewMode,
        showPlanOverlay,
        setShowPlanOverlay,
        togglePlanOverlay,
        filterChannelId,
        activeChipIds,
        setActiveChipIds,
        customChips: Array.isArray(customChips) ? customChips : [],
        isExpanded,
        showFilters,
        dragOverDate,
        isManageModalOpen,
        
        startDate,
        endDate,

        setViewMode,
        setFilterChannelId,
        toggleChip,
        toggleFilters,
        setIsExpanded,
        setIsManageModalOpen,

        nextMonth,
        prevMonth,
        nextWeek,
        prevWeek,
        goToToday,
        filterTasks,
        getTasksForDay,
        saveChip,
        deleteChip,
        handleDragStart,
        handleDragOver,
        handleDrop,
        setDragOverDate 
    };
};
