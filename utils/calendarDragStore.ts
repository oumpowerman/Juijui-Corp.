import React, { useSyncExternalStore } from 'react';
import { Task } from '../types';

export type CalendarDragSource = 'CALENDAR' | 'ContentStock';

export interface WorkboxDragData {
    title: string;
    type: Task['type'];
    content_id: string;
}

export interface CalendarDragPayload {
    taskId: string;
    source: CalendarDragSource;
    task?: Task;
    workboxData?: WorkboxDragData;
}

interface DragStoreState {
    isDragging: boolean;
    payload: CalendarDragPayload | null;
}

let state: DragStoreState = {
    isDragging: false,
    payload: null,
};

let rafId: number | null = null;
let globalListenersAttached = false;
const listeners = new Set<() => void>();

const emitChange = () => {
    listeners.forEach((listener) => listener());
};

const ensureGlobalListeners = () => {
    if (globalListenersAttached || typeof window === 'undefined') return;
    globalListenersAttached = true;

    const handleClear = () => {
        if (state.isDragging || state.payload !== null) {
            clearCalendarDrag();
        }
    };

    window.addEventListener('dragend', handleClear);
    window.addEventListener('blur', handleClear);
};

export const hydrateDraggedTask = (raw: unknown): Task | undefined => {
    if (!raw || typeof raw !== 'object') return undefined;
    const parsed = { ...(raw as Record<string, unknown>) };

    const dateFields = ['startDate', 'endDate', 'shootDate', 'createdAt', 'updatedAt'] as const;
    for (const field of dateFields) {
        const val = parsed[field];
        if (val && !(val instanceof Date)) {
            const d = new Date(val as string | number);
            if (!Number.isNaN(d.getTime())) {
                parsed[field] = d;
            }
        }
    }

    return parsed as unknown as Task;
};

const safeSetData = (dt: DataTransfer | null | undefined, format: string, value: string) => {
    if (!dt) return;
    try {
        dt.setData(format, value);
    } catch {
        // Ignore browser/extension restrictions on specific MIME formats
    }
};

const safeGetData = (dt: DataTransfer | null | undefined, format: string): string => {
    if (!dt) return '';
    try {
        return dt.getData(format) || '';
    } catch {
        return '';
    }
};

export const startCalendarDrag = (e: React.DragEvent, payload: CalendarDragPayload) => {
    ensureGlobalListeners();

    const dt = e.dataTransfer;
    if (dt) {
        try {
            dt.effectAllowed = 'copyMove';
        } catch {
            // Ignore read-only effectAllowed environments
        }
        // Always write standard text/plain first for Firefox, Safari, and extension resilience
        safeSetData(dt, 'text/plain', payload.taskId);
        safeSetData(dt, 'taskId', payload.taskId);
        safeSetData(dt, 'source', payload.source);

        if (payload.workboxData) {
            safeSetData(dt, 'application/json', JSON.stringify(payload.workboxData));
        }
        if (payload.task) {
            safeSetData(dt, 'taskData', JSON.stringify(payload.task));
        }
    }

    if (rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(rafId);
        rafId = null;
    }

    state = {
        ...state,
        payload,
    };

    // Delay setting isDragging by 1 animation frame so the browser captures the drag snapshot
    // before overlay layers switch to pointer-events-none.
    if (typeof requestAnimationFrame !== 'undefined') {
        rafId = requestAnimationFrame(() => {
            rafId = null;
            if (state.payload?.taskId === payload.taskId) {
                state = { ...state, isDragging: true };
                emitChange();
            }
        });
    } else {
        state = { ...state, isDragging: true };
        emitChange();
    }
};

export const clearCalendarDrag = () => {
    if (rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(rafId);
        rafId = null;
    }
    if (!state.isDragging && state.payload === null) return;
    state = {
        isDragging: false,
        payload: null,
    };
    emitChange();
};

export const resolveCalendarDragPayload = (e: React.DragEvent): {
    taskId: string;
    source: string;
    task?: Task;
    workboxData?: WorkboxDragData;
} => {
    const dt = e.dataTransfer;
    const fallback = state.payload;

    const rawTaskId = safeGetData(dt, 'taskId') || safeGetData(dt, 'text/plain') || fallback?.taskId || '';
    const taskId = rawTaskId.trim();
    const source = safeGetData(dt, 'source') || fallback?.source || '';

    let task: Task | undefined;
    const taskDataStr = safeGetData(dt, 'taskData');
    if (taskDataStr) {
        try {
            task = hydrateDraggedTask(JSON.parse(taskDataStr));
        } catch {
            // Fall through to in-memory snapshot
        }
    }
    if (!task && fallback?.task && (!taskId || fallback.task.id === taskId)) {
        task = fallback.task;
    }

    let workboxData: WorkboxDragData | undefined;
    const jsonStr = safeGetData(dt, 'application/json');
    if (jsonStr) {
        try {
            const parsed = JSON.parse(jsonStr) as WorkboxDragData;
            if (parsed && parsed.content_id) {
                workboxData = parsed;
            }
        } catch {
            // Fall through to in-memory workboxData
        }
    }
    if (!workboxData && fallback?.workboxData) {
        workboxData = fallback.workboxData;
    }

    return {
        taskId,
        source,
        task,
        workboxData,
    };
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

const getIsDraggingSnapshot = () => state.isDragging;

export const useIsCalendarDragging = (): boolean => {
    return useSyncExternalStore(subscribe, getIsDraggingSnapshot, () => false);
};
