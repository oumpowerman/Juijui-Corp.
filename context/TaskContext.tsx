import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { Task, ReviewSession, TaskType } from '../types';
import { addMonths, endOfMonth, format } from 'date-fns';
import { getActiveOrgIdSync, getOrgChannelName } from '../lib/tenantStorage';
import {
    CONTENT_SUMMARY_FIELDS,
    CONTENT_SUMMARY_FIELDS_LEGACY,
    TASK_SUMMARY_FIELDS,
    TASK_SUMMARY_FIELDS_LEGACY,
    CONTENT_FULL_SELECT_FIELDS,
    CONTENT_FULL_SELECT_FIELDS_LEGACY,
    TASK_FULL_SELECT_FIELDS,
    TASK_FULL_SELECT_FIELDS_LEGACY,
    mapContentRowToTask,
    mapTaskRowToTask
} from '../lib/taskSchema';

// Helper to replace startOfMonth
const getStartOfMonth = (date: Date) => {
    return new Date(date.getFullYear(), date.getMonth(), 1);
};

interface TaskContextType {
    tasks: Task[];
    setTasks: React.Dispatch<React.SetStateAction<Task[]>>;
    dateRange: { start: Date; end: Date };
    setDateRange: React.Dispatch<React.SetStateAction<{ start: Date; end: Date }>>;
    isFetching: boolean;
    hasFetchedInitial: boolean;
    isAllLoaded: boolean;
    fetchTasks: (forceFull?: boolean) => Promise<void>;
    fetchAllTasks: () => void;
    checkAndExpandRange: (targetDate: Date) => void;
    fetchSubTasks: (contentId: string) => Promise<Task[]>;
    fetchTaskById: (id: string, type?: TaskType) => Promise<Task | null>;
    fetchSubTasksCount: (contentId: string) => Promise<number>;
    fetchCompletedTasks: (params?: { userId?: string; limit?: number; startDate?: Date; endDate?: Date }) => Promise<void>;
}

const TaskContext = createContext<TaskContextType | undefined>(undefined);

export const TaskProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [tasks, setTasksState] = useState<Task[]>([]);
    const [activeOrgId, setActiveOrgId] = useState<string>(() => getActiveOrgIdSync());
    
    // Custom setTasks wrapper that enforces strictly unique task IDs
    const setTasks: React.Dispatch<React.SetStateAction<Task[]>> = useCallback((action) => {
        setTasksState(prev => {
            const rawNext = typeof action === 'function' ? action(prev) : action;
            if (!Array.isArray(rawNext)) return rawNext;
            
            const seen = new Set<string>();
            const unique: Task[] = [];
            for (let i = 0; i < rawNext.length; i++) {
                const item = rawNext[i];
                if (item && item.id) {
                    if (seen.has(item.id)) {
                        const existingIdx = unique.findIndex(u => u.id === item.id);
                        if (existingIdx >= 0) {
                            unique[existingIdx] = { ...unique[existingIdx], ...item };
                        }
                        continue;
                    }
                    seen.add(item.id);
                }
                unique.push(item);
            }
            return unique;
        });
    }, []);

    const [isFetching, setIsFetching] = useState(false);
    const [hasFetchedInitial, setHasFetchedInitial] = useState(false);
    const isFetchingRef = useRef(false);
    const isInitialLoadRef = useRef(true);
    const [isAllLoaded, setIsAllLoaded] = useState(false);

    // In-memory cache & in-flight deduplication for fetchCompletedTasks to prevent repeated DONE scans
    const completedFetchCacheRef = useRef<Map<string, number>>(new Map());
    const completedInFlightRef = useRef<Set<string>>(new Set());
    const hasTaskProjectIdColumnRef = useRef<boolean>(true);
    const hasContentProjectIdColumnRef = useRef<boolean>(true);

    const isMissingProjectIdError = (err: { code?: string; message?: string } | null | undefined): boolean => {
        if (!err) return false;
        return (
            err.code === '42703' ||
            err.code === 'PGRST204' ||
            Boolean(
                err.message &&
                    (err.message.includes('project_id') ||
                        err.message.includes('phase_id') ||
                        err.message.includes('depends_on_task_id') ||
                        err.message.includes('is_milestone') ||
                        err.message.includes('workstream') ||
                        err.message.includes('checklist_items'))
            )
        );
    };

    const getTaskSelectFields = useCallback((full: boolean): string => {
        if (hasTaskProjectIdColumnRef.current) {
            return full ? TASK_FULL_SELECT_FIELDS : TASK_SUMMARY_FIELDS;
        }
        return full ? TASK_FULL_SELECT_FIELDS_LEGACY : TASK_SUMMARY_FIELDS_LEGACY;
    }, []);

    const getContentSelectFields = useCallback((full: boolean): string => {
        if (hasContentProjectIdColumnRef.current) {
            return full ? CONTENT_FULL_SELECT_FIELDS : CONTENT_SUMMARY_FIELDS;
        }
        return full ? CONTENT_FULL_SELECT_FIELDS_LEGACY : CONTENT_SUMMARY_FIELDS_LEGACY;
    }, []);

    // 🚀 FIX ISSUE 4: Local Caching scoped by activeOrgId to mitigate range expansion delays
    useEffect(() => {
        try {
            const cached = localStorage.getItem(`tasks_cache_${activeOrgId}`);
            if (cached) {
                const parsed = JSON.parse(cached);
                const revived = parsed.map((t: any) => ({
                    ...t,
                    startDate: new Date(t.startDate),
                    endDate: new Date(t.endDate),
                    createdAt: new Date(t.createdAt),
                    updatedAt: t.updatedAt ? new Date(t.updatedAt) : undefined,
                    shootDate: t.shootDate ? new Date(t.shootDate) : undefined,
                    reviews: t.reviews?.map((r: any) => ({
                        ...r, 
                        scheduledAt: new Date(r.scheduledAt)
                    }))
                }));
                setTasks(revived);
                console.log('📦 [TaskContext] Loaded tasks from tenant local cache');
            } else {
                setTasksState([]);
            }
        } catch (e) {
            console.warn('⚠️ [TaskContext] Failed to load tasks cache', e);
        }
    }, [activeOrgId, setTasks]);

    useEffect(() => {
        if (tasks.length > 0) {
            const timeoutId = setTimeout(() => {
                try {
                    localStorage.setItem(`tasks_cache_${activeOrgId}`, JSON.stringify(tasks));
                } catch (e) {
                    console.warn('⚠️ [TaskContext] Failed to save tasks cache (Quota exceeded?)', e);
                }
            }, 1000);
            return () => clearTimeout(timeoutId);
        }
    }, [tasks, activeOrgId]);

    // --- Date Windowing State ---
    // Default: Load 3 months back and 3 months forward
    const [dateRange, setDateRange] = useState<{ start: Date, end: Date }>({
        start: addMonths(getStartOfMonth(new Date()), -3),
        end: addMonths(endOfMonth(new Date()), 3)
    });

    // Map Raw DB Data to Unified Task Type (Centralized Logic)
    const mapSupabaseToTask = useCallback((data: any, type: TaskType, isPartial = false): Task => {
        if (type === 'CONTENT' || data.type === 'CONTENT') {
            return mapContentRowToTask(data, isPartial);
        }
        return mapTaskRowToTask(data, isPartial);
    }, []);

    const fetchTasks = useCallback(async (forceFull = false) => {
        if (isFetchingRef.current) return;
        isFetchingRef.current = true;

        // Prevent spinner flickering on background refresh
        // Only show spinner if we have no tasks yet (initial load)
        if (isInitialLoadRef.current) setIsFetching(true); 
        
        const startStr = dateRange.start.toISOString();
        const endStr = dateRange.end.toISOString();
        
        // Calculate 2 months ago for stock filtering
        const twoMonthsAgo = new Date();
        twoMonthsAgo.setMonth(twoMonthsAgo.getMonth() - 2);
        const stockLimitStr = twoMonthsAgo.toISOString();

        const currentOrgId = getActiveOrgIdSync();

        try {
            const buildContentsQuery = (selectFields: string) =>
                supabase
                    .from('contents')
                    .select(selectFields)
                    .eq('org_id', currentOrgId);
            
            const buildTasksQuery = (selectFields: string) => {
                let q = supabase
                    .from('tasks')
                    .select(selectFields)
                    .eq('org_id', currentOrgId);
                if (!isAllLoaded) {
                    q = q
                        .or(`and(content_id.is.null,created_at.gte.${stockLimitStr}),and(end_date.gte.${startStr},start_date.lte.${endStr})`)
                        .or('content_id.is.null,show_on_board.eq.true');
                } else {
                    q = q.or('content_id.is.null,show_on_board.eq.true');
                }
                return q.neq('status', 'DONE');
            };

            const buildRecentDoneQuery = (selectFields: string) =>
                supabase
                    .from('tasks')
                    .select(selectFields)
                    .eq('org_id', currentOrgId)
                    .eq('status', 'DONE')
                    .order('end_date', { ascending: false })
                    .limit(80);

            const contentSelect = getContentSelectFields(forceFull);
            const taskSelect = getTaskSelectFields(forceFull);

            // 🚀 STAGE 3: Concurrent Fetching (Promise.all with 3 queries instead of 20+)
            let [contentsResult, tasksResult, doneResult] = await Promise.all([
                buildContentsQuery(contentSelect),
                buildTasksQuery(taskSelect),
                buildRecentDoneQuery(taskSelect)
            ]);

            if (hasContentProjectIdColumnRef.current && isMissingProjectIdError(contentsResult.error)) {
                hasContentProjectIdColumnRef.current = false;
                contentsResult = await buildContentsQuery(getContentSelectFields(forceFull));
            }

            if (
                hasTaskProjectIdColumnRef.current &&
                (isMissingProjectIdError(tasksResult.error) || isMissingProjectIdError(doneResult.error))
            ) {
                hasTaskProjectIdColumnRef.current = false;
                const legacySelect = getTaskSelectFields(forceFull);
                [tasksResult, doneResult] = await Promise.all([
                    buildTasksQuery(legacySelect),
                    buildRecentDoneQuery(legacySelect)
                ]);
            }

            let newTasks: Task[] = [];
            
            if (contentsResult.error) console.warn("Contents fetch warning:", contentsResult.error.message);
            else if (contentsResult.data) {
                newTasks = [...newTasks, ...contentsResult.data.map(d => mapSupabaseToTask(d, 'CONTENT', !forceFull))];
            }

            if (tasksResult.error) console.warn("Tasks fetch warning:", tasksResult.error.message);
            else if (tasksResult.data) {
                newTasks = [...newTasks, ...tasksResult.data.map(d => mapSupabaseToTask(d, 'TASK', !forceFull))];
            }

            // Merge in recent DONE tasks while avoiding duplicates
            if (!doneResult.error && doneResult.data && doneResult.data.length > 0) {
                const mappedDone = doneResult.data.map(d => mapSupabaseToTask(d, 'TASK', !forceFull));
                const existingTaskIds = new Set(newTasks.map(t => t.id));
                const uniqueDone = mappedDone.filter(t => !existingTaskIds.has(t.id));
                newTasks = [...newTasks, ...uniqueDone];
            }

            setTasks(newTasks);
        } catch (err) {
            console.error('Fetch error:', err);
        } finally {
            setIsFetching(false);
            setHasFetchedInitial(true);
            isFetchingRef.current = false;
            isInitialLoadRef.current = false;
        }
    }, [dateRange, isAllLoaded, mapSupabaseToTask, setTasks]);

    // 🚀 Lazy/On-Demand Completed Tasks Loader with In-Memory Cache & Deduplication
    const fetchCompletedTasks = useCallback(async (params?: { userId?: string; limit?: number; startDate?: Date; endDate?: Date }) => {
        const currentOrgId = getActiveOrgIdSync();
        const startKey = params?.startDate ? format(params.startDate, 'yyyy-MM-dd') : 'none';
        const endKey = params?.endDate ? format(params.endDate, 'yyyy-MM-dd') : 'none';
        const userKey = params?.userId || 'all';
        const limitVal = params?.limit || 150;
        const cacheKey = `${currentOrgId}:${userKey}:${startKey}:${endKey}:${limitVal}`;

        const COMPLETED_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes TTL
        const lastFetchedAt = completedFetchCacheRef.current.get(cacheKey);
        if (lastFetchedAt && (Date.now() - lastFetchedAt < COMPLETED_CACHE_TTL_MS)) {
            return;
        }
        if (completedInFlightRef.current.has(cacheKey)) {
            return;
        }

        completedInFlightRef.current.add(cacheKey);
        setIsFetching(true);
        try {
            const buildCompletedQuery = (selectFields: string) => {
                let q = supabase
                    .from('tasks')
                    .select(selectFields)
                    .eq('org_id', currentOrgId)
                    .eq('status', 'DONE');

                if (params?.userId) {
                    q = q.contains('assignee_ids', [params.userId]);
                }
                if (params?.startDate) {
                    q = q.gte('end_date', params.startDate.toISOString());
                }
                if (params?.endDate) {
                    q = q.lte('start_date', params.endDate.toISOString());
                }

                return q
                    .order('end_date', { ascending: false })
                    .limit(limitVal);
            };

            let { data, error } = await buildCompletedQuery(getTaskSelectFields(false));
            if (hasTaskProjectIdColumnRef.current && isMissingProjectIdError(error)) {
                hasTaskProjectIdColumnRef.current = false;
                const retry = await buildCompletedQuery(getTaskSelectFields(false));
                data = retry.data;
                error = retry.error;
            }
            if (error) throw error;

            completedFetchCacheRef.current.set(cacheKey, Date.now());

            if (data) {
                const mapped = data.map(d => mapSupabaseToTask(d, 'TASK', true));
                setTasks(prev => {
                    const existingIds = new Set(prev.map(t => t.id));
                    const uniqueNew = mapped.filter(t => !existingIds.has(t.id));
                    return uniqueNew.length > 0 ? [...prev, ...uniqueNew] : prev;
                });
            }
        } catch (err) {
            console.error('fetchCompletedTasks failed:', err);
        } finally {
            completedInFlightRef.current.delete(cacheKey);
            setIsFetching(false);
        }
    }, [mapSupabaseToTask, setTasks]);

    const fetchSubTasks = useCallback(async (contentId: string): Promise<Task[]> => {
        const currentOrgId = getActiveOrgIdSync();
        try {
            const { data, error } = await supabase
                .from('tasks')
                .select('*')
                .eq('org_id', currentOrgId)
                .eq('content_id', contentId)
                .order('created_at', { ascending: true });

            if (error) throw error;
            return data ? data.map(d => mapSupabaseToTask(d, 'TASK')) : [];
        } catch (err) {
            console.error('Fetch sub-tasks failed', err);
            return [];
        }
    }, [mapSupabaseToTask]);

    const fetchSubTasksCount = useCallback(async (contentId: string): Promise<number> => {
        const currentOrgId = getActiveOrgIdSync();
        try {
            const { count, error } = await supabase
                .from('tasks')
                .select('*', { count: 'exact', head: true })
                .eq('org_id', currentOrgId)
                .eq('content_id', contentId);

            if (error) throw error;
            return count || 0;
        } catch (err) {
            console.error('Fetch sub-tasks count failed', err);
            return 0;
        }
    }, []);

    const fetchTaskById = useCallback(async (id: string, type?: TaskType): Promise<Task | null> => {
        if (!id) return null;

        const attemptFetch = async (targetType: TaskType): Promise<Task | null> => {
            const table = targetType === 'TASK' ? 'tasks' : 'contents';
            const fullFields = targetType === 'TASK' ? getTaskSelectFields(true) : getContentSelectFields(true);
            try {
                let { data, error } = await supabase.from(table).select(fullFields).eq('id', id).maybeSingle();
                if (targetType === 'TASK' && hasTaskProjectIdColumnRef.current && isMissingProjectIdError(error)) {
                    hasTaskProjectIdColumnRef.current = false;
                    const legacyRetry = await supabase.from(table).select(getTaskSelectFields(true)).eq('id', id).maybeSingle();
                    data = legacyRetry.data;
                    error = legacyRetry.error;
                } else if (targetType === 'CONTENT' && hasContentProjectIdColumnRef.current && isMissingProjectIdError(error)) {
                    hasContentProjectIdColumnRef.current = false;
                    const legacyRetry = await supabase.from(table).select(getContentSelectFields(true)).eq('id', id).maybeSingle();
                    data = legacyRetry.data;
                    error = legacyRetry.error;
                }
                if (error) {
                    console.warn(`[TaskContext] Error with full fields for ${targetType}, retrying with summary fields:`, error.message);
                    const retry = await supabase.from(table).select(targetType === 'TASK' ? getTaskSelectFields(false) : getContentSelectFields(false)).eq('id', id).maybeSingle();
                    if (!retry.error && retry.data) {
                        data = retry.data;
                    }
                }
                if (data) {
                    return mapSupabaseToTask(data, targetType);
                }
            } catch (e) {
                console.warn(`[TaskContext] Failed fetch on ${table}:`, e);
            }
            return null;
        };

        try {
            const primaryType = type || 'CONTENT';
            let result = await attemptFetch(primaryType);

            // If not found in primary table and no explicit type was specified, try the other table
            if (!result && !type) {
                result = await attemptFetch('TASK');
            }

            if (result) {
                setTasks(prev => {
                    const idx = prev.findIndex(t => t.id === result!.id);
                    if (idx >= 0) {
                        const next = [...prev];
                        next[idx] = result!;
                        return next;
                    }
                    return [result!, ...prev];
                });
            }

            return result;
        } catch (err) {
            console.error(`[TaskContext] Failed to fetch single task ${id}:`, err);
            return null;
        }
    }, [mapSupabaseToTask]);

    const checkAndExpandRange = useCallback((targetDate: Date) => {
        if (isAllLoaded) return; 
        const target = new Date(targetDate);
        let needsUpdate = false;
        let newStart = dateRange.start;
        let newEnd = dateRange.end;

        if (target < dateRange.start) {
            newStart = addMonths(getStartOfMonth(target), -1);
            needsUpdate = true;
        }
        if (target > dateRange.end) {
            newEnd = addMonths(endOfMonth(target), 1);
            needsUpdate = true;
        }

        if (needsUpdate) {
            console.log(`Expanding data range: ${format(newStart, 'yyyy-MM')} to ${format(newEnd, 'yyyy-MM')}`);
            setDateRange({ start: newStart, end: newEnd });
        }
    }, [dateRange, isAllLoaded]);

    const fetchAllTasks = useCallback(async () => {
        if (isAllLoaded) return;
        setIsAllLoaded(true);
    }, [isAllLoaded]);

    // Trigger fetch when dateRange or isAllLoaded changes
    useEffect(() => {
        fetchTasks();
    }, [dateRange, isAllLoaded, fetchTasks]);

    // Listen for workspace switch to reset tasks and reload for the new organization
    useEffect(() => {
        const handleWorkspaceSwitch = (e: Event) => {
            const customEvent = e as CustomEvent<{ orgId?: string }>;
            const nextOrgId = customEvent.detail?.orgId || getActiveOrgIdSync();
            setActiveOrgId(nextOrgId);
            setTasksState([]);
            setHasFetchedInitial(false);
            setIsAllLoaded(false);
            isFetchingRef.current = false;
            isInitialLoadRef.current = true;
            completedFetchCacheRef.current.clear();
            completedInFlightRef.current.clear();
            fetchTasks(true);
        };
        window.addEventListener('org-workspace-switched', handleWorkspaceSwitch);
        return () => window.removeEventListener('org-workspace-switched', handleWorkspaceSwitch);
    }, [fetchTasks]);

    const realtimeStateRef = useRef({ dateRange, isAllLoaded, fetchTasks });
    useEffect(() => {
        realtimeStateRef.current = { dateRange, isAllLoaded, fetchTasks };
    }, [dateRange, isAllLoaded, fetchTasks]);

    // --- REALTIME CONNECTION (SINGLE INSTANCE PER ORG) ---
    useEffect(() => {
        console.log('🔌 [TaskContext] Connecting to Realtime...');

        const pendingTaskIds = new Set<string>();
        const pendingContentIds = new Set<string>();
        let batchFlushTimer: ReturnType<typeof setTimeout> | null = null;
        let hasSubscribedOnce = false;

        const flushQueuedHydration = async () => {
            const taskIds = Array.from(pendingTaskIds);
            const contentIds = Array.from(pendingContentIds);
            pendingTaskIds.clear();
            pendingContentIds.clear();

            const currentOrgId = getActiveOrgIdSync();
            const BATCH_LIMIT = 50;

            const fetchAndMergeType = async (ids: string[], type: 'TASK' | 'CONTENT') => {
                if (ids.length === 0) return;
                const table = type === 'TASK' ? 'tasks' : 'contents';
                const selectFields = type === 'TASK' ? getTaskSelectFields(true) : getContentSelectFields(true);
                const hydratedTasks: Task[] = [];

                for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
                    const chunkIds = ids.slice(i, i + BATCH_LIMIT);
                    let query = supabase.from(table).select(selectFields).in('id', chunkIds);
                    if (currentOrgId) {
                        query = query.eq('org_id', currentOrgId);
                    }
                    let { data, error } = await query;
                    if (type === 'TASK' && hasTaskProjectIdColumnRef.current && isMissingProjectIdError(error)) {
                        hasTaskProjectIdColumnRef.current = false;
                        let legacyQuery = supabase.from(table).select(getTaskSelectFields(true)).in('id', chunkIds);
                        if (currentOrgId) {
                            legacyQuery = legacyQuery.eq('org_id', currentOrgId);
                        }
                        const retry = await legacyQuery;
                        data = retry.data;
                    } else if (type === 'CONTENT' && hasContentProjectIdColumnRef.current && isMissingProjectIdError(error)) {
                        hasContentProjectIdColumnRef.current = false;
                        let legacyQuery = supabase.from(table).select(getContentSelectFields(true)).in('id', chunkIds);
                        if (currentOrgId) {
                            legacyQuery = legacyQuery.eq('org_id', currentOrgId);
                        }
                        const retry = await legacyQuery;
                        data = retry.data;
                    }
                    if (Array.isArray(data)) {
                        data.forEach((row: any) => {
                            hydratedTasks.push(mapSupabaseToTask(row, type));
                        });
                    }
                }

                if (hydratedTasks.length === 0) return;

                const { dateRange: curRange, isAllLoaded: curAllLoaded } = realtimeStateRef.current;

                setTasks(current => {
                    const existingIds = new Set(current.map(t => t.id));
                    const additions: Task[] = [];

                    hydratedTasks.forEach(newTask => {
                        if (existingIds.has(newTask.id)) return;
                        const isScheduledInRange = newTask.startDate && newTask.endDate &&
                            newTask.endDate >= curRange.start && newTask.startDate <= curRange.end;
                        const isDoneOrApprove = newTask.status && (newTask.status.toLowerCase().includes('done') || newTask.status.toLowerCase().includes('approve'));
                        const allowUnscheduled = curAllLoaded || (type === 'CONTENT' ? isDoneOrApprove : (newTask.showOnBoard));

                        if ((newTask.isUnscheduled && allowUnscheduled) || (!newTask.isUnscheduled && isScheduledInRange)) {
                            additions.push(newTask);
                            existingIds.add(newTask.id);
                        }
                    });

                    return additions.length > 0 ? [...current, ...additions] : current;
                });
            };

            await Promise.all([
                fetchAndMergeType(taskIds, 'TASK'),
                fetchAndMergeType(contentIds, 'CONTENT')
            ]);
        };

        const queueRecordHydration = (id: string, type: 'TASK' | 'CONTENT') => {
            if (!id) return;
            if (type === 'TASK') pendingTaskIds.add(id);
            else pendingContentIds.add(id);

            if (batchFlushTimer) clearTimeout(batchFlushTimer);
            batchFlushTimer = setTimeout(() => {
                batchFlushTimer = null;
                flushQueuedHydration();
            }, 450);
        };

        const handleIncrementalUpdate = (payload: any, type: 'TASK' | 'CONTENT') => {
            const currentOrgId = getActiveOrgIdSync();
            if (payload.new?.org_id && payload.new.org_id !== currentOrgId) return;

            if (payload.eventType === 'INSERT') {
                if (payload.new?.id) {
                    queueRecordHydration(payload.new.id, type);
                }
            } else if (payload.eventType === 'UPDATE') {
                const { dateRange: curRange, isAllLoaded: curAllLoaded } = realtimeStateRef.current;
                // 🚀 SMART STATE HYDRATION:
                setTasks(prev => {
                    const existingTask = prev.find(t => t.id === payload.new.id);
                    if (existingTask) {
                        const mappedPartial = mapSupabaseToTask(payload.new, type, true);
                        
                        const mergedTask = {
                            ...existingTask,
                            ...mappedPartial,
                            reviews: existingTask.reviews && existingTask.reviews.length > 0 && (!payload.new.task_reviews) 
                                ? existingTask.reviews 
                                : mappedPartial.reviews,
                            sponsorship: existingTask.sponsorship && (!payload.new.sponsorship_details)
                                ? existingTask.sponsorship
                                : mappedPartial.sponsorship,
                            parentContentTitle: existingTask.parentContentTitle || mappedPartial.parentContentTitle,
                            hasAnalytics: existingTask.hasAnalytics || mappedPartial.hasAnalytics,
                            analyticsStatus: existingTask.analyticsStatus !== 'NONE' 
                                ? existingTask.analyticsStatus 
                                : mappedPartial.analyticsStatus,
                        };

                        const isScheduledInRange = mergedTask.startDate && mergedTask.endDate && 
                            mergedTask.endDate >= curRange.start && mergedTask.startDate <= curRange.end;
                        
                        const isDoneOrApprove = mergedTask.status && (mergedTask.status.toLowerCase().includes('done') || mergedTask.status.toLowerCase().includes('approve'));
                        const allowUnscheduled = curAllLoaded || (type === 'CONTENT' ? isDoneOrApprove : (mergedTask.showOnBoard));

                        if ((mergedTask.isUnscheduled && allowUnscheduled) || (!mergedTask.isUnscheduled && isScheduledInRange)) {
                            return prev.map(t => t.id === payload.new.id ? mergedTask : t);
                        } else {
                            return prev.filter(t => t.id !== payload.new.id);
                        }
                    } else {
                        if (payload.new?.id) {
                            queueRecordHydration(payload.new.id, type);
                        }
                        return prev;
                    }
                });
            } else if (payload.eventType === 'DELETE') {
                setTasks(prev => prev.filter(t => t.id !== payload.old.id));
            }
        };

        const channel = supabase
            .channel(getOrgChannelName('global-tasks-channel-main', activeOrgId))
            .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, (p) => handleIncrementalUpdate(p, 'TASK'))
            .on('postgres_changes', { event: '*', schema: 'public', table: 'contents' }, (p) => handleIncrementalUpdate(p, 'CONTENT'))
            .on('postgres_changes', { event: '*', schema: 'public', table: 'task_reviews' }, (payload) => {
                const eventType = payload.eventType;
                const newRecord = payload.new as any;
                const oldRecord = payload.old as any;
                const taskId = newRecord?.task_id || newRecord?.content_id || oldRecord?.task_id || oldRecord?.content_id;
                if (!taskId) return;
                
                setTasks(prev => {
                    const existing = prev.find(t => t.id === taskId);
                    if (!existing) return prev;
                    
                    let updatedReviews = existing.reviews ? [...existing.reviews] : [];

                    if (eventType === 'INSERT') {
                        const rSession: ReviewSession = {
                            id: newRecord.id,
                            taskId: taskId,
                            round: newRecord.round,
                            scheduledAt: new Date(newRecord.scheduled_at),
                            reviewerId: newRecord.reviewer_id,
                            status: newRecord.status,
                            feedback: newRecord.feedback,
                            feedbackCategories: Array.isArray(newRecord.feedback_categories) ? newRecord.feedback_categories : [],
                            acknowledgedBy: Array.isArray(newRecord.acknowledged_by) ? newRecord.acknowledged_by : [],
                            acknowledgedAt: newRecord.acknowledged_at ? new Date(newRecord.acknowledged_at) : undefined,
                            isCompleted: newRecord.is_completed
                        };
                        if (!updatedReviews.some(r => r.id === rSession.id)) {
                            updatedReviews.push(rSession);
                        }
                    } else if (eventType === 'UPDATE') {
                        const rSession: ReviewSession = {
                            id: newRecord.id,
                            taskId: taskId,
                            round: newRecord.round,
                            scheduledAt: new Date(newRecord.scheduled_at),
                            reviewerId: newRecord.reviewer_id,
                            status: newRecord.status,
                            feedback: newRecord.feedback,
                            feedbackCategories: Array.isArray(newRecord.feedback_categories) ? newRecord.feedback_categories : [],
                            acknowledgedBy: Array.isArray(newRecord.acknowledged_by) ? newRecord.acknowledged_by : [],
                            acknowledgedAt: newRecord.acknowledged_at ? new Date(newRecord.acknowledged_at) : undefined,
                            isCompleted: newRecord.is_completed
                        };
                        const exists = updatedReviews.some(r => r.id === rSession.id);
                        updatedReviews = exists
                            ? updatedReviews.map(r => r.id === rSession.id ? rSession : r)
                            : [...updatedReviews, rSession];
                    } else if (eventType === 'DELETE') {
                        updatedReviews = updatedReviews.filter(r => r.id !== oldRecord.id);
                    }

                    updatedReviews.sort((a, b) => a.round - b.round);

                    const updatedTask = {
                        ...existing,
                        reviews: updatedReviews
                    };

                    return prev.map(t => t.id === taskId ? updatedTask : t);
                });
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'content_analytics' }, (payload) => {
                const newRecord = payload.new as any;
                const oldRecord = payload.old as any;
                const contentId = newRecord?.content_id || oldRecord?.content_id;
                if (!contentId) return;

                supabase.from('content_analytics')
                    .select('id, platform')
                    .eq('content_id', contentId)
                    .then(({ data: analyticsData }) => {
                        setTasks(prev => {
                            const existing = prev.find(t => t.id === contentId);
                            if (!existing) return prev;

                            const analytics = analyticsData || [];
                            const hasAnalytics = analytics.length > 0;
                            
                            const filledPlatforms = analytics.map((r: any) => r.platform).filter(Boolean);
                            let analyticsStatus: 'NONE' | 'PARTIAL' | 'COMPLETE' = 'NONE';
                            
                            if (filledPlatforms.length > 0) {
                                const platforms = existing.targetPlatforms || [];
                                if (platforms.length === 0) {
                                    analyticsStatus = 'COMPLETE';
                                } else {
                                    const allMatched = platforms.every((p: string) => filledPlatforms.includes(p));
                                    analyticsStatus = allMatched ? 'COMPLETE' : 'PARTIAL';
                                }
                            }

                            const updated = {
                                ...existing,
                                hasAnalytics,
                                analyticsStatus
                            };

                            return prev.map(t => t.id === contentId ? updated : t);
                        });
                    });
            })
            .subscribe((status) => {
                if (status === 'SUBSCRIBED') {
                    console.log('✅ [TaskContext] Realtime Connected!');
                    if (hasSubscribedOnce && !isInitialLoadRef.current) {
                        console.log('🔄 [TaskContext] Re-syncing tasks after reconnect...');
                        realtimeStateRef.current.fetchTasks();
                    }
                    hasSubscribedOnce = true;
                }
            });

        return () => { 
            console.log('🔌 [TaskContext] Disconnecting...');
            if (batchFlushTimer) {
                clearTimeout(batchFlushTimer);
                batchFlushTimer = null;
            }
            pendingTaskIds.clear();
            pendingContentIds.clear();
            supabase.removeChannel(channel); 
        };
    }, [mapSupabaseToTask, activeOrgId, setTasks]);

    return (
        <TaskContext.Provider value={{
            tasks, setTasks,
            dateRange, setDateRange,
            isFetching, hasFetchedInitial, isAllLoaded,
            fetchTasks, fetchAllTasks, checkAndExpandRange, fetchSubTasks, fetchTaskById, fetchSubTasksCount,
            fetchCompletedTasks
        }}>
            {children}
        </TaskContext.Provider>
    );
};

export const useTaskContext = () => {
    const context = useContext(TaskContext);
    if (!context) throw new Error('useTaskContext must be used within a TaskProvider');
    return context;
};
