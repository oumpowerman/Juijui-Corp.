import { differenceInCalendarDays, endOfDay, startOfDay } from 'date-fns';
import { Task } from '../types';
import {
    Project,
    ProjectHealthStatus,
    ProjectPortfolioSortMode,
    ProjectUrgencySummary,
} from '../types/project';
import { isTaskCompleted } from '../constants';

export interface TaskDependencyConflict {
    predecessor: Task;
    overlapDays: number;
}

export const formatThb = (amount: number): string => {
    const safe = Number.isFinite(amount) ? amount : 0;
    return `฿${safe.toLocaleString('th-TH', { maximumFractionDigits: 0 })}`;
};

export interface TaskChecklistStats {
    total: number;
    done: number;
    percent: number;
}

export const getTaskChecklistStats = (task: Task): TaskChecklistStats => {
    const items = Array.isArray(task.checklistItems) ? task.checklistItems : [];
    const total = items.length;
    if (total === 0) return { total: 0, done: 0, percent: 0 };
    const done = items.filter((item) => item.isDone).length;
    return {
        total,
        done,
        percent: Math.round((done / total) * 100),
    };
};

export const findTaskDependencyConflict = (
    task: Task,
    projectTasks: Task[]
): TaskDependencyConflict | null => {
    if (!task.dependsOnTaskId) return null;
    const predecessor = projectTasks.find((t) => t.id === task.dependsOnTaskId);
    if (!predecessor) return null;
    if (isTaskCompleted(predecessor.status as string)) return null;

    const predEnd = startOfDay(new Date(predecessor.endDate || predecessor.startDate));
    const taskStart = startOfDay(new Date(task.startDate || task.endDate));
    // Task should ideally start after predecessor finishes (or at least >= predEnd)
    if (taskStart < predEnd) {
        return {
            predecessor,
            overlapDays: Math.max(1, differenceInCalendarDays(predEnd, taskStart)),
        };
    }
    return null;
};

export const computeProjectUrgencySummary = (
    project: Project,
    projectTasks: Task[],
    now: Date = new Date()
): ProjectUrgencySummary => {
    const todayStart = startOfDay(now);
    const totalTasks = projectTasks.length;
    let completedTasks = 0;
    let overdueCount = 0;
    let urgentCount = 0;
    let blockedCount = 0;

    projectTasks.forEach((task) => {
        const done = isTaskCompleted(task.status as string);
        if (done) {
            completedTasks++;
            return;
        }
        const tEnd = endOfDay(new Date(task.endDate || task.startDate));
        if (tEnd < todayStart) overdueCount++;
        if (task.priority === 'URGENT') urgentCount++;
        if (task.status === 'BLOCKED' || findTaskDependencyConflict(task, projectTasks)) {
            blockedCount++;
        }
    });

    const autoProgress =
        totalTasks > 0
            ? Math.round((completedTasks / totalTasks) * 100)
            : project.status === 'COMPLETED'
              ? 100
              : 0;
    const progressPercent =
        typeof project.progressOverride === 'number' ? project.progressOverride : autoProgress;

    const explicitHealth = project.healthStatus || 'ON_TRACK';
    let computedHealth: ProjectHealthStatus = explicitHealth;
    if (explicitHealth === 'ON_TRACK') {
        if (overdueCount >= 2 || blockedCount >= 2) computedHealth = 'DELAYED';
        else if (overdueCount === 1 || blockedCount === 1) computedHealth = 'AT_RISK';
    }

    let score = 0;
    if (project.isPinned) score += 20;
    if (computedHealth === 'DELAYED') score += 120;
    else if (computedHealth === 'AT_RISK') score += 70;
    if (project.priority === 'URGENT') score += 50;
    else if (project.priority === 'HIGH') score += 25;

    score += overdueCount * 35;
    score += urgentCount * 15;
    score += blockedCount * 20;

    if (project.targetLaunchDate && project.status !== 'COMPLETED' && project.status !== 'ARCHIVED') {
        const daysLeft = differenceInCalendarDays(startOfDay(project.targetLaunchDate), todayStart);
        if (daysLeft <= 0) score += 45;
        else if (daysLeft <= 7) score += 25;
        else if (daysLeft <= 14) score += 10;
    }

    return {
        score,
        overdueCount,
        urgentCount,
        blockedCount,
        totalTasks,
        completedTasks,
        progressPercent,
        computedHealth,
    };
};

export const sortProjectsByPortfolioMode = (
    projects: Project[],
    urgencyMap: Map<string, ProjectUrgencySummary>,
    mode: ProjectPortfolioSortMode
): Project[] => {
    const list = [...projects];
    list.sort((a, b) => {
        if (mode === 'NAME_ASC') {
            return (a.name || '').localeCompare(b.name || '', 'th');
        }
        if (mode === 'LAUNCH_ASC') {
            const aTime = a.targetLaunchDate ? new Date(a.targetLaunchDate).getTime() : Number.MAX_SAFE_INTEGER;
            const bTime = b.targetLaunchDate ? new Date(b.targetLaunchDate).getTime() : Number.MAX_SAFE_INTEGER;
            if (aTime !== bTime) return aTime - bTime;
            return (a.name || '').localeCompare(b.name || '', 'th');
        }
        if (mode === 'PINNED_RECENT') {
            const pinDiff = Number(b.isPinned) - Number(a.isPinned);
            if (pinDiff !== 0) return pinDiff;
            const aUpd = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
            const bUpd = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
            return bUpd - aUpd;
        }
        // Default: URGENCY
        const ua = urgencyMap.get(a.id)?.score ?? 0;
        const ub = urgencyMap.get(b.id)?.score ?? 0;
        if (ua !== ub) return ub - ua;
        const pinDiff = Number(b.isPinned) - Number(a.isPinned);
        if (pinDiff !== 0) return pinDiff;
        return (a.name || '').localeCompare(b.name || '', 'th');
    });
    return list;
};

export interface PackedLaneSegment {
    task: Task;
    startCol: number;
    endCol: number;
    span: number;
    slotIndex: number;
    isRealStart: boolean;
    isRealEnd: boolean;
    continuesFromPrev: boolean;
    continuesToNext: boolean;
}

export const packLaneTasks = (
    laneTasks: Task[],
    rangeStart: Date,
    rangeEnd: Date,
    totalCols: number
): { segments: PackedLaneSegment[]; slotCount: number } => {
    const grid: (Task | null)[][] = Array.from({ length: totalCols }, () => []);
    const segments: PackedLaneSegment[] = [];

    const visibleTasks = laneTasks.filter((t) => {
        if (t.isUnscheduled) return false;
        const tStart = startOfDay(new Date(t.startDate || t.endDate));
        const tEnd = endOfDay(new Date(t.endDate || t.startDate));
        return tStart <= rangeEnd && tEnd >= rangeStart;
    });

    const sorted = [...visibleTasks].sort((a, b) => {
        const startA = startOfDay(new Date(a.startDate || a.endDate)).getTime();
        const startB = startOfDay(new Date(b.startDate || b.endDate)).getTime();
        const endA = endOfDay(new Date(a.endDate || a.startDate)).getTime();
        const endB = endOfDay(new Date(b.endDate || b.startDate)).getTime();

        const durA = endA - startA;
        const durB = endB - startB;
        if (durA !== durB) return durB - durA;
        if (startA !== startB) return startA - startB;
        return (a.title || '').localeCompare(b.title || '');
    });

    let maxSlot = 0;

    sorted.forEach((task) => {
        const tStart = startOfDay(new Date(task.startDate || task.endDate));
        const tEnd = endOfDay(new Date(task.endDate || task.startDate));

        const startDayIndex = differenceInCalendarDays(tStart, rangeStart);
        const endDayIndex = differenceInCalendarDays(tEnd, rangeStart);

        const startCol = Math.max(0, startDayIndex);
        const endCol = Math.min(totalCols - 1, endDayIndex);
        if (startCol >= totalCols || endCol < 0) return;

        let rowIndex = 0;
        while (true) {
            let isFree = true;
            for (let c = startCol; c <= endCol; c++) {
                if (grid[c][rowIndex] !== undefined) {
                    isFree = false;
                    break;
                }
            }
            if (isFree) break;
            rowIndex++;
        }

        for (let c = startCol; c <= endCol; c++) {
            grid[c][rowIndex] = task;
        }

        maxSlot = Math.max(maxSlot, rowIndex + 1);
        segments.push({
            task,
            startCol,
            endCol,
            span: endCol - startCol + 1,
            slotIndex: rowIndex,
            isRealStart: startDayIndex >= 0,
            isRealEnd: endDayIndex <= totalCols - 1,
            continuesFromPrev: startDayIndex < 0,
            continuesToNext: endDayIndex > totalCols - 1,
        });
    });

    return { segments, slotCount: Math.max(1, maxSlot) };
};
