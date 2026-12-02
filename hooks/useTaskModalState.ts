import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Task, User, TaskType, Script, ReviewSession, ReviewStatus } from '../types';
import { useTaskContext } from '../context/TaskContext';
import { useUserSession } from '../context/UserSessionContext';
import { useScripts } from './useScripts';
import { supabase } from '../lib/supabase';
import { getOrgChannelName } from '../lib/tenantStorage';
import {
    QC_REVISION_ACK_EVENT,
    QC_REVISION_UPDATED_EVENT,
    acknowledgeRevisionReview,
    getLatestReviewSession,
    isUnacknowledgedRevisionForUser,
    isUserMemberOfTask
} from '../utils/revisionHelpers';

export interface UseTaskModalStateProps {
    isOpen: boolean;
    initialData?: Task | null;
    initialViewMode?: string | null;
    lockedType?: TaskType | null;
    currentUser?: User;
}

export const useTaskModalState = ({
    isOpen,
    initialData,
    initialViewMode,
    lockedType,
    currentUser,
}: UseTaskModalStateProps) => {
    const { fetchTaskById, setTasks, fetchSubTasksCount } = useTaskContext();
    const { fetchMissingProfiles } = useUserSession();
    const { getScriptById, updateScript } = useScripts(currentUser || { id: '', name: '', role: 'MEMBER' } as User);

    // Subtask count
    const [subTaskCount, setSubTaskCount] = useState<number>(0);

    // Comment count
    const [commentCount, setCommentCount] = useState<number>(0);

    // Script relationship states
    const [hasLinkedScript, setHasLinkedScript] = useState(false);
    const [contentScriptId, setContentScriptId] = useState<string | null>(null);

    // Main View State
    const [viewMode, setViewMode] = useState<'DETAILS' | 'COMMENTS' | 'ASSETS' | 'HISTORY' | 'WIKI' | 'LOGISTICS' | 'SCRIPT'>((initialViewMode as any) || 'DETAILS');
    const [mode, setMode] = useState<'VIEW' | 'EDIT'>('VIEW');
    const [isMobile, setIsMobile] = useState(false);
    const [isNavExpanded, setIsNavExpanded] = useState(false);
    
    // Lazy Loading Data State
    const [detailedData, setDetailedData] = useState<Task | null>(null);
    const [isLoadingDetails, setIsLoadingDetails] = useState(false);

    // Tab State (Content vs Task) - Synced with props
    const [activeTab, setActiveTab] = useState<TaskType>('CONTENT');

    // Script Data for General Task
    const [taskScript, setTaskScript] = useState<Script | null>(null);

    // Authoritative live task reviews (for Revision Banner, Nav Red Dots & TaskHistory)
    const [liveReviews, setLiveReviews] = useState<ReviewSession[]>([]);
    const [isAcknowledgingRevision, setIsAcknowledgingRevision] = useState(false);

    // Mobile Detection
    useEffect(() => {
        const checkMobile = () => setIsMobile(window.innerWidth < 1024);
        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);

    // Sync state when modal opens or props change
    const lastTaskIdRef = useRef<string | null>(null);
    const wasOpenRef = useRef(false);

    useEffect(() => {
        if (isOpen) {
            const isNewTask = initialData?.id !== lastTaskIdRef.current;
            const justOpened = !wasOpenRef.current;

            if (justOpened || isNewTask) {
                const startInEditMode = initialViewMode === 'EDIT' || Boolean((initialData as any)?._openInEditMode);
                setViewMode(startInEditMode ? 'DETAILS' : ((initialViewMode as any) || 'DETAILS'));
                setIsNavExpanded(false); 
                
                if (initialData) {
                    setActiveTab(initialData.type || 'CONTENT');
                    setMode(startInEditMode ? 'EDIT' : 'VIEW');
                    setLiveReviews(initialData.reviews || []);
                } else {
                    setMode('EDIT');
                    setDetailedData(null);
                    setLiveReviews([]);
                    setIsLoadingDetails(false);
                    if (lockedType) {
                        setActiveTab(lockedType);
                    } else {
                        setActiveTab('CONTENT');
                    }
                }
                lastTaskIdRef.current = initialData?.id || null;
            } else if (initialViewMode && initialViewMode !== 'EDIT') {
                // Handle deep link / notification click opening a specific tab (e.g. HISTORY) while modal is already open on the same task
                setViewMode(initialViewMode as any);
            }

            // LAZY LOADING LOGIC (Always check if we need full data when viewing a task)
            if (initialData && (initialData as any)._isPartial && detailedData?.id !== initialData.id) {
                const loadDetails = async () => {
                    setIsLoadingDetails(true);
                    console.log(`🔍 [TaskModal] Lazy loading full data for ${initialData.type}: ${initialData.id}`);
                    const fullTask = await fetchTaskById(initialData.id, initialData.type);
                    if (fullTask) {
                        setDetailedData(fullTask);
                        setTasks((prev: Task[]) => prev.map((t: Task) => t.id === fullTask.id ? fullTask : t));
                    }
                    setIsLoadingDetails(false);
                };
                loadDetails();
            } else if (initialData && !(initialData as any)._isPartial && detailedData) {
                // If we have full data and the new initialData is also full, we can clear detailedData
                setDetailedData(null);
            }

            wasOpenRef.current = true;
        } else {
            wasOpenRef.current = false;
        }
    }, [isOpen, initialData?.id, initialData?.type, lockedType, initialViewMode, fetchTaskById, setTasks, detailedData?.id]);

    const taskData = detailedData || initialData;

    // Hydrate missing user profiles (assignees, idea owners, editors) on-demand
    useEffect(() => {
        if (isOpen && taskData) {
            const userIdsToHydrate: string[] = [];
            if (taskData.assigneeIds && Array.isArray(taskData.assigneeIds)) {
                userIdsToHydrate.push(...taskData.assigneeIds);
            }
            if (taskData.ideaOwnerIds && Array.isArray(taskData.ideaOwnerIds)) {
                userIdsToHydrate.push(...taskData.ideaOwnerIds);
            }
            if (taskData.editorIds && Array.isArray(taskData.editorIds)) {
                userIdsToHydrate.push(...taskData.editorIds);
            }

            const uniqueIds = Array.from(new Set(userIdsToHydrate.filter(Boolean)));
            if (uniqueIds.length > 0) {
                fetchMissingProfiles(uniqueIds);
            }
        }
    }, [isOpen, taskData?.id, taskData?.assigneeIds, taskData?.ideaOwnerIds, taskData?.editorIds, fetchMissingProfiles]);

    // Sync whether a script exists for CONTENT tasks or TASK tasks
    useEffect(() => {
        if (isOpen && taskData?.id) {
            if (taskData.type === 'TASK') {
                const hasScript = !!taskData.scriptId;
                setHasLinkedScript(hasScript);
                setContentScriptId(null);
            } else if (taskData.type === 'CONTENT') {
                const checkScript = async () => {
                    const { data, error } = await supabase
                        .from('scripts')
                        .select('id')
                        .eq('content_id', taskData.id)
                        .maybeSingle();
                    if (!error && data) {
                        setHasLinkedScript(true);
                        setContentScriptId(data.id);
                    } else {
                        setHasLinkedScript(false);
                        setContentScriptId(null);
                    }
                };
                checkScript();

                // Live subscription to keep tab up to date if a script gets created/deleted
                const scriptChannel = supabase
                    .channel(`nav-script-link-${taskData.id}`)
                    .on(
                        'postgres_changes',
                        { event: '*', schema: 'public', table: 'scripts', filter: `content_id=eq.${taskData.id}` },
                        () => {
                            checkScript();
                        }
                    )
                    .subscribe();

                return () => {
                    supabase.removeChannel(scriptChannel);
                };
            }
        } else {
            setHasLinkedScript(false);
            setContentScriptId(null);
        }
    }, [isOpen, taskData?.id, taskData?.type, taskData?.scriptId]);

    // Load Script if viewing script tab
    useEffect(() => {
        if (viewMode === 'SCRIPT') {
            const targetScriptId = taskData?.type === 'TASK' ? taskData?.scriptId : contentScriptId;
            if (targetScriptId) {
                const loadScript = async () => {
                    const script = await getScriptById(targetScriptId);
                    setTaskScript(script);
                };
                loadScript();
            } else {
                setTaskScript(null);
            }
        }
    }, [viewMode, taskData?.type, taskData?.scriptId, contentScriptId, getScriptById]);

    // Fetch Subtask Count if it's a CONTENT type
    useEffect(() => {
        if (isOpen && taskData?.id && taskData.type === 'CONTENT') {
            const loadCount = async () => {
                const count = await fetchSubTasksCount(taskData.id);
                setSubTaskCount(count);
            };
            loadCount();
        } else {
            setSubTaskCount(0);
        }
    }, [isOpen, taskData?.id, taskData?.type, fetchSubTasksCount]);

    // Fetch Comment Count and Sync Real-time
    useEffect(() => {
        if (isOpen && taskData?.id) {
            const loadCommentCount = async () => {
                const foreignKey = taskData.type === 'CONTENT' ? 'content_id' : 'task_id';
                const { count, error } = await supabase
                    .from('task_comments')
                    .select('*', { count: 'exact', head: true })
                    .eq(foreignKey, taskData.id);
                    
                if (!error && count !== null) {
                    setCommentCount(count);
                }
            };
            loadCommentCount();
            
            const foreignKey = taskData.type === 'CONTENT' ? 'content_id' : 'task_id';
            const channel = supabase
                .channel(`nav-comment-count-${taskData.id}`)
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'task_comments', filter: `${foreignKey}=eq.${taskData.id}` },
                    () => {
                        loadCommentCount();
                    }
                )
                .subscribe();
                
            return () => {
                supabase.removeChannel(channel);
            };
        } else {
            setCommentCount(0);
        }
    }, [isOpen, taskData?.id, taskData?.type]);

    // Fetch & Realtime Sync task_reviews for Revision Alert Banner, Nav Red Dots & TaskHistory
    useEffect(() => {
        if (!isOpen || !taskData?.id) {
            setLiveReviews([]);
            return;
        }

        const taskId = taskData.id;
        const foreignKey = taskData.type === 'CONTENT' ? 'content_id' : 'task_id';
        let cancelled = false;

        const mapRows = (rows: any[]): ReviewSession[] =>
            rows
                .map((r: any) => ({
                    id: r.id,
                    taskId,
                    round: r.round,
                    scheduledAt: new Date(r.scheduled_at || r.created_at || Date.now()),
                    reviewerId: r.reviewer_id,
                    status: r.status as ReviewStatus,
                    feedback: r.feedback,
                    isCompleted: Boolean(r.is_completed),
                    submissionNotes: r.submission_notes,
                    qualityScore: r.quality_score,
                    feedbackCategories: Array.isArray(r.feedback_categories) ? r.feedback_categories : [],
                    submissionAssetUrl: r.submission_asset_url,
                    manualBonus: r.manual_bonus,
                    acknowledgedBy: Array.isArray(r.acknowledged_by) ? r.acknowledged_by : [],
                    acknowledgedAt: r.acknowledged_at ? new Date(r.acknowledged_at) : undefined
                }))
                .sort((a, b) => (a.round || 0) - (b.round || 0));

        const loadReviews = async () => {
            const fullCols =
                'id, round, status, is_completed, scheduled_at, reviewer_id, feedback, feedback_categories, submission_notes, quality_score, submission_asset_url, manual_bonus, acknowledged_by, acknowledged_at';
            const fallbackCols =
                'id, round, status, is_completed, scheduled_at, reviewer_id, feedback, feedback_categories, submission_notes, quality_score, submission_asset_url, manual_bonus';

            let { data, error } = await supabase
                .from('task_reviews')
                .select(fullCols)
                .eq(foreignKey, taskId)
                .order('round', { ascending: true });

            if (error && (error.message?.includes('acknowledged_by') || error.code === '42703')) {
                const retry = await supabase
                    .from('task_reviews')
                    .select(fallbackCols)
                    .eq(foreignKey, taskId)
                    .order('round', { ascending: true });
                data = retry.data as any;
                error = retry.error;
            }

            if (!cancelled && !error && Array.isArray(data)) {
                const mapped = mapRows(data);
                setLiveReviews(mapped);
            }
        };

        loadReviews();

        const handleAckEvent = (e: Event) => {
            const detail = (e as CustomEvent<{ reviewId?: string; userId?: string }>).detail;
            if (!detail?.reviewId || !detail?.userId) return;
            setLiveReviews(prev =>
                prev.map(r =>
                    r.id === detail.reviewId
                        ? {
                              ...r,
                              acknowledgedBy: Array.from(new Set([...(r.acknowledgedBy || []), detail.userId!])),
                              acknowledgedAt: new Date()
                          }
                        : r
                )
            );
        };

        const handleUpdatedEvent = () => {
            loadReviews();
        };

        window.addEventListener(QC_REVISION_ACK_EVENT, handleAckEvent);
        window.addEventListener(QC_REVISION_UPDATED_EVENT, handleUpdatedEvent);

        const channel = supabase
            .channel(getOrgChannelName(`modal-task-reviews-${taskId}`))
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'task_reviews', filter: `${foreignKey}=eq.${taskId}` },
                () => {
                    loadReviews();
                }
            )
            .subscribe();

        return () => {
            cancelled = true;
            window.removeEventListener(QC_REVISION_ACK_EVENT, handleAckEvent);
            window.removeEventListener(QC_REVISION_UPDATED_EVENT, handleUpdatedEvent);
            supabase.removeChannel(channel);
        };
    }, [isOpen, taskData?.id, taskData?.type]);

    const taskReviews = useMemo(() => {
        if (liveReviews.length > 0) return liveReviews;
        return taskData?.reviews || [];
    }, [liveReviews, taskData?.reviews]);

    const latestReview = useMemo(() => getLatestReviewSession(taskReviews), [taskReviews]);

    const latestRevisionReview = useMemo(() => {
        return latestReview && latestReview.status === 'REVISE' ? latestReview : null;
    }, [latestReview]);

    const hasUnacknowledgedRevision = useMemo(() => {
        if (!latestRevisionReview || !currentUser?.id) return false;
        const isMember = isUserMemberOfTask(taskData, currentUser.id) || currentUser.role === 'ADMIN';
        if (!isMember) return false;
        return isUnacknowledgedRevisionForUser(latestRevisionReview, currentUser.id);
    }, [latestRevisionReview, taskData, currentUser?.id, currentUser?.role]);

    const handleAcknowledgeRevision = useCallback(async () => {
        if (!latestRevisionReview || !currentUser?.id || isAcknowledgingRevision) return;
        setIsAcknowledgingRevision(true);
        try {
            const { acknowledgedBy } = await acknowledgeRevisionReview(
                latestRevisionReview.id,
                currentUser.id,
                latestRevisionReview.acknowledgedBy || [],
                taskData?.id
            );
            setLiveReviews(prev =>
                prev.map(r =>
                    r.id === latestRevisionReview.id
                        ? { ...r, acknowledgedBy, acknowledgedAt: new Date() }
                        : r
                )
            );
        } finally {
            setIsAcknowledgingRevision(false);
        }
    }, [latestRevisionReview, currentUser?.id, isAcknowledgingRevision, taskData?.id]);

    return {
        viewMode, setViewMode,
        mode, setMode,
        isMobile,
        isNavExpanded, setIsNavExpanded,
        isLoadingDetails,
        activeTab,
        taskData,
        taskScript,
        updateScript,
        subTaskCount,
        assetCount: taskData?.assets?.length || 0,
        commentCount,
        hasLinkedScript,
        taskReviews,
        latestRevisionReview,
        hasUnacknowledgedRevision,
        isAcknowledgingRevision,
        handleAcknowledgeRevision
    };
};
