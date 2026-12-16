import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
    format,
    addMonths,
    subMonths,
    addWeeks,
    subWeeks,
    startOfMonth,
    endOfMonth,
    startOfWeek,
    endOfWeek,
    eachDayOfInterval,
    differenceInCalendarDays,
    addDays,
    isAfter,
    startOfDay,
} from 'date-fns';
import { ProjectWorkstream, Task } from '../../../types';
import { ProjectPortfolioSortMode, ProjectStatus } from '../../../types/project';
import {
    startCalendarDrag,
    resolveCalendarDragPayload,
    clearCalendarDrag,
} from '../../../utils/calendarDragStore';
import { getActiveOrgIdSync } from '../../../lib/tenantStorage';
import { CalendarNavDirection } from '../motion/projectCalendarMotion';

export type ProjectCalendarViewType = 'MONTH' | 'WEEK' | 'LANES';

export interface PersistedProjectCalendarPrefs {
    selectedProjectIds: string[];
    selectedCategories: string[];
    selectedStatuses: ProjectStatus[];
    selectedAssigneeIds: string[];
    selectedTaskStatuses: string[];
    selectedWorkstreams: ProjectWorkstream[];
    includeContentTasks: boolean;
    urgentOnly: boolean;
    showCompleted: boolean;
    isSecondaryBarOpen: boolean;
    hideEmptyProjects: boolean;
    portfolioSort: ProjectPortfolioSortMode;
}

const DEFAULT_PREFS: PersistedProjectCalendarPrefs = {
    selectedProjectIds: [],
    selectedCategories: [],
    selectedStatuses: [],
    selectedAssigneeIds: [],
    selectedTaskStatuses: [],
    selectedWorkstreams: [],
    includeContentTasks: true,
    urgentOnly: false,
    showCompleted: false,
    isSecondaryBarOpen: true,
    hideEmptyProjects: false,
    portfolioSort: 'URGENCY',
};

const getPrefsStorageKey = (orgId: string, userId?: string): string =>
    `juijui_proj_cal_prefs_v1:${orgId}:${userId || 'anon'}`;

const readPrefs = (orgId: string, userId?: string): PersistedProjectCalendarPrefs => {
    if (typeof window === 'undefined') return DEFAULT_PREFS;
    try {
        const raw = localStorage.getItem(getPrefsStorageKey(orgId, userId));
        if (!raw) return DEFAULT_PREFS;
        const parsed = JSON.parse(raw) as Partial<PersistedProjectCalendarPrefs> & {
            assigneeScope?: string;
        };

        // Migrate legacy single assigneeScope -> multi-select selectedAssigneeIds
        let selectedAssigneeIds: string[] = Array.isArray(parsed.selectedAssigneeIds)
            ? parsed.selectedAssigneeIds
            : [];
        if (selectedAssigneeIds.length === 0 && typeof parsed.assigneeScope === 'string') {
            if (parsed.assigneeScope === 'ONLY_ME' && userId) {
                selectedAssigneeIds = [userId];
            } else if (parsed.assigneeScope !== 'ALL' && parsed.assigneeScope !== 'ONLY_ME') {
                selectedAssigneeIds = [parsed.assigneeScope];
            }
        }

        return {
            selectedProjectIds: Array.isArray(parsed.selectedProjectIds) ? parsed.selectedProjectIds : [],
            selectedCategories: Array.isArray(parsed.selectedCategories) ? parsed.selectedCategories : [],
            selectedStatuses: Array.isArray(parsed.selectedStatuses) ? parsed.selectedStatuses : [],
            selectedAssigneeIds,
            selectedTaskStatuses: Array.isArray(parsed.selectedTaskStatuses)
                ? parsed.selectedTaskStatuses
                : [],
            selectedWorkstreams: Array.isArray(parsed.selectedWorkstreams)
                ? parsed.selectedWorkstreams
                : [],
            includeContentTasks:
                typeof parsed.includeContentTasks === 'boolean' ? parsed.includeContentTasks : true,
            urgentOnly: Boolean(parsed.urgentOnly),
            showCompleted: Boolean(parsed.showCompleted),
            isSecondaryBarOpen:
                typeof parsed.isSecondaryBarOpen === 'boolean' ? parsed.isSecondaryBarOpen : true,
            hideEmptyProjects: Boolean(parsed.hideEmptyProjects),
            portfolioSort: parsed.portfolioSort || 'URGENCY',
        };
    } catch {
        return DEFAULT_PREFS;
    }
};

export interface UseProjectCalendarProps {
    currentUserId?: string;
    tasks: Task[];
    onMoveTask: (task: Task) => Promise<boolean | void> | boolean | void;
    onRequestDelay?: (task: Task, newStartDate: Date, newEndDate: Date) => void;
    onRangeChange?: (date: Date) => void;
}

export const useProjectCalendar = ({
    currentUserId,
    tasks,
    onMoveTask,
    onRequestDelay,
    onRangeChange,
}: UseProjectCalendarProps) => {
    const [activeOrgId, setActiveOrgId] = useState<string>(() => getActiveOrgIdSync());
    const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
    const [navDirection, setNavDirection] = useState<CalendarNavDirection>(0);
    const [calendarViewType, setCalendarViewTypeRaw] = useState<ProjectCalendarViewType>(() => {
        if (typeof window !== 'undefined' && window.innerWidth < 768) {
            return 'WEEK';
        }
        return 'MONTH';
    });
    const [isExpanded, setIsExpanded] = useState<boolean>(false);
    const [dragOverDate, setDragOverDate] = useState<Date | null>(null);

    const setCalendarViewType = useCallback((nextView: ProjectCalendarViewType) => {
        setNavDirection(0);
        setCalendarViewTypeRaw(nextView);
    }, []);

    const [prefs, setPrefs] = useState<PersistedProjectCalendarPrefs>(() =>
        readPrefs(getActiveOrgIdSync(), currentUserId)
    );

    // Reload org-scoped preferences on workspace switch
    useEffect(() => {
        const handleSwitch = () => {
            const nextOrg = getActiveOrgIdSync();
            setActiveOrgId(nextOrg);
            setPrefs(readPrefs(nextOrg, currentUserId));
        };
        window.addEventListener('org-workspace-switched', handleSwitch);
        return () => window.removeEventListener('org-workspace-switched', handleSwitch);
    }, [currentUserId]);

    // Persist preferences
    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            localStorage.setItem(getPrefsStorageKey(activeOrgId, currentUserId), JSON.stringify(prefs));
        } catch {
            // Ignore storage quota errors
        }
    }, [activeOrgId, currentUserId, prefs]);

    // Notify TaskContext to expand date window when navigating
    useEffect(() => {
        onRangeChange?.(currentDate);
    }, [currentDate, onRangeChange]);

    // Period boundaries
    const { rangeStart, rangeEnd, weeks, monthDays } = useMemo(() => {
        const mStart = startOfMonth(currentDate);
        const mEnd = endOfMonth(currentDate);
        const mDays = eachDayOfInterval({ start: mStart, end: mEnd });

        if (calendarViewType === 'WEEK') {
            const wStart = startOfWeek(currentDate, { weekStartsOn: 0 });
            const wEnd = endOfWeek(currentDate, { weekStartsOn: 0 });
            const days = eachDayOfInterval({ start: wStart, end: wEnd });
            return {
                rangeStart: wStart,
                rangeEnd: wEnd,
                weeks: [days],
                monthDays: mDays,
            };
        }

        if (calendarViewType === 'LANES') {
            return {
                rangeStart: mStart,
                rangeEnd: mEnd,
                weeks: [mDays],
                monthDays: mDays,
            };
        }

        const gridStart = startOfWeek(mStart, { weekStartsOn: 0 });
        const gridEnd = endOfWeek(mEnd, { weekStartsOn: 0 });
        const allDays = eachDayOfInterval({ start: gridStart, end: gridEnd });

        const chunkedWeeks: Date[][] = [];
        for (let i = 0; i < allDays.length; i += 7) {
            chunkedWeeks.push(allDays.slice(i, i + 7));
        }

        return {
            rangeStart: gridStart,
            rangeEnd: gridEnd,
            weeks: chunkedWeeks,
            monthDays: mDays,
        };
    }, [calendarViewType, currentDate]);

    const periodKey = useMemo(() => {
        if (calendarViewType === 'WEEK') {
            return `WEEK-${format(startOfWeek(currentDate, { weekStartsOn: 0 }), 'yyyy-MM-dd')}`;
        }
        return `${calendarViewType}-${format(currentDate, 'yyyy-MM')}`;
    }, [calendarViewType, currentDate]);

    const prevPeriod = useCallback(() => {
        setNavDirection(-1);
        setCurrentDate((prev) => (calendarViewType === 'WEEK' ? subWeeks(prev, 1) : subMonths(prev, 1)));
    }, [calendarViewType]);

    const nextPeriod = useCallback(() => {
        setNavDirection(1);
        setCurrentDate((prev) => (calendarViewType === 'WEEK' ? addWeeks(prev, 1) : addMonths(prev, 1)));
    }, [calendarViewType]);

    const goToToday = useCallback(() => {
        setNavDirection(0);
        setCurrentDate(new Date());
    }, []);

    const jumpToDate = useCallback((targetDate: Date) => {
        setNavDirection((prev) => {
            void prev;
            return targetDate.getTime() >= currentDate.getTime() ? 1 : -1;
        });
        setCurrentDate(targetDate);
    }, [currentDate]);

    // Filter setters
    const setSelectedProjectIds = useCallback((ids: string[] | ((prev: string[]) => string[])) => {
        setPrefs((prev) => ({
            ...prev,
            selectedProjectIds: typeof ids === 'function' ? ids(prev.selectedProjectIds) : ids,
        }));
    }, []);

    const toggleProjectSelection = useCallback((projectId: string) => {
        setPrefs((prev) => {
            const exists = prev.selectedProjectIds.includes(projectId);
            return {
                ...prev,
                selectedProjectIds: exists
                    ? prev.selectedProjectIds.filter((id) => id !== projectId)
                    : [...prev.selectedProjectIds, projectId],
            };
        });
    }, []);

    const setSelectedCategories = useCallback((cats: string[]) => {
        setPrefs((prev) => ({ ...prev, selectedCategories: cats }));
    }, []);

    const setSelectedStatuses = useCallback((statuses: ProjectStatus[]) => {
        setPrefs((prev) => ({ ...prev, selectedStatuses: statuses }));
    }, []);

    const setSelectedAssigneeIds = useCallback((ids: string[] | ((prev: string[]) => string[])) => {
        setPrefs((prev) => ({
            ...prev,
            selectedAssigneeIds: typeof ids === 'function' ? ids(prev.selectedAssigneeIds) : ids,
        }));
    }, []);

    const setSelectedTaskStatuses = useCallback((statuses: string[] | ((prev: string[]) => string[])) => {
        setPrefs((prev) => ({
            ...prev,
            selectedTaskStatuses:
                typeof statuses === 'function' ? statuses(prev.selectedTaskStatuses) : statuses,
        }));
    }, []);

    const setSelectedWorkstreams = useCallback(
        (workstreams: ProjectWorkstream[] | ((prev: ProjectWorkstream[]) => ProjectWorkstream[])) => {
            setPrefs((prev) => ({
                ...prev,
                selectedWorkstreams:
                    typeof workstreams === 'function'
                        ? workstreams(prev.selectedWorkstreams)
                        : workstreams,
            }));
        },
        []
    );

    const setIncludeContentTasks = useCallback((include: boolean) => {
        setPrefs((prev) => ({ ...prev, includeContentTasks: include }));
    }, []);

    const setUrgentOnly = useCallback((urgent: boolean) => {
        setPrefs((prev) => ({ ...prev, urgentOnly: urgent }));
    }, []);

    const setShowCompleted = useCallback((show: boolean) => {
        setPrefs((prev) => ({ ...prev, showCompleted: show }));
    }, []);

    const setIsSecondaryBarOpen = useCallback((open: boolean | ((prev: boolean) => boolean)) => {
        setPrefs((prev) => ({
            ...prev,
            isSecondaryBarOpen: typeof open === 'function' ? open(prev.isSecondaryBarOpen) : open,
        }));
    }, []);

    const setHideEmptyProjects = useCallback((hide: boolean) => {
        setPrefs((prev) => ({ ...prev, hideEmptyProjects: hide }));
    }, []);

    const setPortfolioSort = useCallback((sort: ProjectPortfolioSortMode) => {
        setPrefs((prev) => ({ ...prev, portfolioSort: sort }));
    }, []);

    const resetFilters = useCallback(() => {
        setPrefs((prev) => ({
            ...DEFAULT_PREFS,
            isSecondaryBarOpen: prev.isSecondaryBarOpen,
            portfolioSort: prev.portfolioSort,
        }));
    }, []);

    // Drag & Drop handlers (preserving multi-day span)
    const handleTaskDragStart = useCallback(
        (e: React.DragEvent, taskId: string) => {
            const task = tasks.find((t) => t.id === taskId);
            startCalendarDrag(e, {
                taskId,
                source: 'CALENDAR',
                task,
            });
        },
        [tasks]
    );

    const handleDragOver = useCallback((e: React.DragEvent, day: Date) => {
        e.preventDefault();
        setDragOverDate((prev) => (prev && prev.getTime() === day.getTime() ? prev : day));
    }, []);

    const handleDragLeave = useCallback(() => {
        setDragOverDate(null);
    }, []);

    const handleDrop = useCallback(
        (e: React.DragEvent, targetDay: Date) => {
            e.preventDefault();
            setDragOverDate(null);

            const payload = resolveCalendarDragPayload(e);
            clearCalendarDrag();
            if (!payload.taskId) return;

            const task = tasks.find((t) => t.id === payload.taskId) || payload.task;
            if (!task) return;

            const origStart = startOfDay(new Date(task.startDate || task.endDate));
            const origEnd = startOfDay(new Date(task.endDate || task.startDate));
            const durationDays = Math.max(0, differenceInCalendarDays(origEnd, origStart));

            const newStartDate = startOfDay(targetDay);
            const newEndDate = addDays(newStartDate, durationDays);

            if (newStartDate.getTime() === origStart.getTime() && newEndDate.getTime() === origEnd.getTime()) {
                return;
            }

            if (onRequestDelay && isAfter(newEndDate, origEnd)) {
                onRequestDelay(task, newStartDate, newEndDate);
                return;
            }

            onMoveTask({
                ...task,
                startDate: newStartDate,
                endDate: newEndDate,
                isUnscheduled: false,
                _patchFields: ['startDate', 'endDate', 'isUnscheduled'],
            });
        },
        [onMoveTask, onRequestDelay, tasks]
    );

    return {
        currentDate,
        setCurrentDate,
        navDirection,
        periodKey,
        calendarViewType,
        setCalendarViewType,
        isExpanded,
        setIsExpanded,
        rangeStart,
        rangeEnd,
        weeks,
        monthDays,
        prevPeriod,
        nextPeriod,
        goToToday,
        jumpToDate,

        // Filters
        selectedProjectIds: prefs.selectedProjectIds,
        selectedCategories: prefs.selectedCategories,
        selectedStatuses: prefs.selectedStatuses,
        selectedAssigneeIds: prefs.selectedAssigneeIds,
        selectedTaskStatuses: prefs.selectedTaskStatuses,
        selectedWorkstreams: prefs.selectedWorkstreams,
        includeContentTasks: prefs.includeContentTasks,
        urgentOnly: prefs.urgentOnly,
        showCompleted: prefs.showCompleted,
        isSecondaryBarOpen: prefs.isSecondaryBarOpen,
        hideEmptyProjects: prefs.hideEmptyProjects,
        portfolioSort: prefs.portfolioSort,
        setSelectedProjectIds,
        toggleProjectSelection,
        setSelectedCategories,
        setSelectedStatuses,
        setSelectedAssigneeIds,
        setSelectedTaskStatuses,
        setSelectedWorkstreams,
        setIncludeContentTasks,
        setUrgentOnly,
        setShowCompleted,
        setIsSecondaryBarOpen,
        setHideEmptyProjects,
        setPortfolioSort,
        resetFilters,

        // Drag & Drop
        dragOverDate,
        handleTaskDragStart,
        handleDragOver,
        handleDragLeave,
        handleDrop,
    };
};
