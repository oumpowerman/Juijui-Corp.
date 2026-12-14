import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { ReviewSession, ReviewStatus, Task } from '../types';
import { useToast } from '../context/ToastContext';
import { useDemoSandbox } from '../context/DemoSandboxContext';
import {
    getActiveOrgIdSync,
    getOrgChannelName,
    getOrgRealtimeFilter
} from '../lib/tenantStorage';

interface RawTaskSource {
    id: string;
    title: string;
    description?: string | null;
    status: string;
    channel_id?: string | null;
    start_date?: string | null;
    end_date?: string | null;
    assignee_ids?: string[] | null;
    idea_owner_ids?: string[] | null;
    editor_ids?: string[] | null;
    assignee_type?: string | null;
    assets?: Task['assets'] | null;
    target_position?: string | null;
    caution?: string | null;
    importance?: string | null;
    difficulty?: string | null;
    estimated_hours?: number | null;
    sla_revert_count?: number | null;
}

interface RawReviewRow {
    id: string;
    task_id?: string | null;
    content_id?: string | null;
    round: number;
    scheduled_at: string;
    created_at?: string | null;
    reviewer_id?: string | null;
    status: ReviewStatus;
    feedback?: string | null;
    is_completed: boolean;
    submission_notes?: string | null;
    quality_score?: number | null;
    feedback_categories?: string[] | null;
    submission_asset_url?: string | null;
    manual_bonus?: number | null;
    acknowledged_by?: string[] | null;
    acknowledged_at?: string | null;
    tasks?: RawTaskSource | null;
    contents?: RawTaskSource | null;
}

const mapRawReviewRow = (r: RawReviewRow): ReviewSession | null => {
    const sourceData = r.tasks || r.contents;
    if (!sourceData) return null;

    const mappedTask: Task = {
        id: sourceData.id,
        title: sourceData.title,
        description: sourceData.description || '',
        status: sourceData.status,
        channelId: sourceData.channel_id || undefined,
        startDate: sourceData.start_date ? new Date(sourceData.start_date) : new Date(),
        endDate: sourceData.end_date ? new Date(sourceData.end_date) : new Date(),
        assigneeIds: sourceData.assignee_ids || [],
        ideaOwnerIds: sourceData.idea_owner_ids || [],
        editorIds: sourceData.editor_ids || [],
        assigneeType: (sourceData.assignee_type as Task['assigneeType']) || undefined,
        type: r.contents ? 'CONTENT' : 'TASK',
        assets: sourceData.assets || [],
        targetPosition: sourceData.target_position || undefined,
        caution: sourceData.caution || undefined,
        importance: sourceData.importance || undefined,
        difficulty: (sourceData.difficulty as Task['difficulty']) || 'MEDIUM',
        estimatedHours: sourceData.estimated_hours || 0,
        sla_revert_count: sourceData.sla_revert_count || 0,
        priority: 'MEDIUM',
        tags: []
    };

    return {
        id: r.id,
        taskId: r.task_id || r.content_id || sourceData.id,
        round: r.round,
        scheduledAt: new Date(r.scheduled_at),
        createdAt: r.created_at ? new Date(r.created_at) : new Date(r.scheduled_at),
        reviewerId: r.reviewer_id ?? null,
        status: r.status,
        feedback: r.feedback || undefined,
        isCompleted: Boolean(r.is_completed),
        submissionNotes: r.submission_notes || undefined,
        qualityScore: r.quality_score ?? undefined,
        feedbackCategories: r.feedback_categories || [],
        submissionAssetUrl: r.submission_asset_url || undefined,
        manualBonus: r.manual_bonus ?? undefined,
        acknowledgedBy: Array.isArray(r.acknowledged_by) ? r.acknowledged_by : [],
        acknowledgedAt: r.acknowledged_at ? new Date(r.acknowledged_at) : undefined,
        task: mappedTask
    };
};

export const useReviews = () => {
    const [reviews, setReviews] = useState<ReviewSession[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [highlightedId, setHighlightedId] = useState<string | null>(null);
    const [activeOrgId, setActiveOrgId] = useState<string>(() => getActiveOrgIdSync());

    const { showToast } = useToast();
    const { isDemoMode } = useDemoSandbox();

    const isFirstLoad = useRef(true);
    const instanceIdRef = useRef<string>(Math.random().toString(36).slice(2, 8));

    // Reset state & refresh cleanly when switching organization workspace
    useEffect(() => {
        const handleWorkspaceSwitch = () => {
            const nextOrgId = getActiveOrgIdSync();
            setReviews([]);
            setError(null);
            setHighlightedId(null);
            isFirstLoad.current = true;
            setActiveOrgId(nextOrgId);
        };

        window.addEventListener('org-workspace-switched', handleWorkspaceSwitch);
        return () => {
            window.removeEventListener('org-workspace-switched', handleWorkspaceSwitch);
        };
    }, []);

    const fetchReviews = useCallback(
        async (isBackground = false) => {
            if (isDemoMode) {
                setIsLoading(false);
                setError(null);
                isFirstLoad.current = false;
                return;
            }

            if (isFirstLoad.current && !isBackground) setIsLoading(true);
            setError(null);

            try {
                const { data, error: queryError } = await supabase
                    .from('task_reviews')
                    .select(`
                        *,
                        tasks (*),
                        contents (*)
                    `)
                    .order('scheduled_at', { ascending: false })
                    .limit(100);

                if (queryError) throw queryError;

                if (data) {
                    const mappedReviews = (data as unknown as RawReviewRow[])
                        .map(mapRawReviewRow)
                        .filter((item): item is ReviewSession => item !== null);
                    setReviews(mappedReviews);
                }
            } catch (err: unknown) {
                const message = err instanceof Error ? err.message : 'ไม่สามารถโหลดคิวงานส่งตรวจได้';
                console.error('Fetch reviews error:', err);
                setError(message);
            } finally {
                setIsLoading(false);
                isFirstLoad.current = false;
            }
        },
        [isDemoMode]
    );

    // Surgical single-row fetch for Realtime updates
    const fetchSingleReview = useCallback(
        async (id: string) => {
            if (isDemoMode) return;
            try {
                const { data, error: queryError } = await supabase
                    .from('task_reviews')
                    .select(`
                        *,
                        tasks (*),
                        contents (*)
                    `)
                    .eq('id', id)
                    .single();

                if (queryError || !data) return;

                const mapped = mapRawReviewRow(data as unknown as RawReviewRow);
                if (!mapped) return;

                setReviews(prev => {
                    const exists = prev.some(r => r.id === id);
                    if (exists) {
                        return prev.map(r => (r.id === id ? mapped : r));
                    }
                    return [mapped, ...prev];
                });
            } catch (err) {
                console.error('Single Review Fetch Error:', err);
            }
        },
        [isDemoMode]
    );

    const updateReviewStatus = useCallback(
        async (
            reviewId: string,
            status: ReviewStatus,
            feedback?: string,
            reviewerId?: string,
            qualityScore?: number,
            categories?: string[],
            manualBonus?: number
        ) => {
            if (isDemoMode) {
                setReviews(prev =>
                    prev.map(r =>
                        r.id === reviewId
                            ? {
                                  ...r,
                                  status,
                                  feedback,
                                  isCompleted: status === 'PASSED',
                                  reviewerId: reviewerId || r.reviewerId,
                                  qualityScore: qualityScore ?? r.qualityScore,
                                  feedbackCategories: categories ?? r.feedbackCategories,
                                  manualBonus: manualBonus ?? r.manualBonus
                              }
                            : r
                    )
                );
                setHighlightedId(reviewId);
                showToast(
                    status === 'PASSED' ? 'อนุมัติงานแล้ว! (โหมดทดลอง)' : 'ส่งกลับแก้ไขแล้ว (โหมดทดลอง)',
                    status === 'PASSED' ? 'success' : 'warning'
                );
                return;
            }

            try {
                const payload: Record<string, unknown> = {
                    status,
                    feedback,
                    is_completed: status === 'PASSED',
                    quality_score: qualityScore,
                    feedback_categories: categories,
                    manual_bonus: manualBonus
                };

                if (reviewerId) payload.reviewer_id = reviewerId;

                const { error: updateError } = await supabase
                    .from('task_reviews')
                    .update(payload)
                    .eq('id', reviewId);

                if (updateError) throw updateError;

                // Optimistic update local state for immediate UI responsiveness
                setReviews(prev =>
                    prev.map(r =>
                        r.id === reviewId
                            ? {
                                  ...r,
                                  status,
                                  feedback,
                                  isCompleted: status === 'PASSED',
                                  reviewerId: reviewerId || r.reviewerId,
                                  qualityScore: qualityScore ?? r.qualityScore,
                                  feedbackCategories: categories ?? r.feedbackCategories,
                                  manualBonus: manualBonus ?? r.manualBonus
                              }
                            : r
                    )
                );

                setHighlightedId(reviewId);
                showToast(
                    status === 'PASSED' ? 'อนุมัติงานแล้ว! ✅' : 'ส่งกลับแก้ไขแล้ว 🛠️',
                    status === 'PASSED' ? 'success' : 'warning'
                );
            } catch (err: unknown) {
                const message = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ';
                showToast('อัปเดตไม่สำเร็จ: ' + message, 'error');
                throw err;
            }
        },
        [isDemoMode, showToast]
    );

    // Org-isolated Realtime orchestrator
    useEffect(() => {
        fetchReviews();

        if (isDemoMode) {
            return;
        }

        const channelName = getOrgChannelName(
            `quality-gate-realtime-${instanceIdRef.current}`,
            activeOrgId
        );
        const orgFilter = getOrgRealtimeFilter(activeOrgId);

        const channel = supabase
            .channel(channelName)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'task_reviews', filter: orgFilter },
                payload => {
                    if (payload.eventType === 'DELETE') {
                        const deletedId = (payload.old as { id?: string } | null)?.id;
                        if (deletedId) {
                            setReviews(prev => prev.filter(r => r.id !== deletedId));
                        }
                    } else {
                        const changedId = (payload.new as { id?: string } | null)?.id;
                        if (changedId) {
                            fetchSingleReview(changedId);
                        }
                    }
                }
            )
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'tasks', filter: orgFilter },
                payload => {
                    const updated = payload.new as Partial<RawTaskSource> | null;
                    if (!updated?.id) return;
                    setReviews(prev =>
                        prev.map(r => {
                            if (r.taskId === updated.id && r.task) {
                                return {
                                    ...r,
                                    task: {
                                        ...r.task,
                                        title: updated.title ?? r.task.title,
                                        status: updated.status ?? r.task.status
                                    }
                                };
                            }
                            return r;
                        })
                    );
                }
            )
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'contents', filter: orgFilter },
                payload => {
                    const updated = payload.new as Partial<RawTaskSource> | null;
                    if (!updated?.id) return;
                    setReviews(prev =>
                        prev.map(r => {
                            if (r.taskId === updated.id && r.task) {
                                return {
                                    ...r,
                                    task: {
                                        ...r.task,
                                        title: updated.title ?? r.task.title,
                                        status: updated.status ?? r.task.status
                                    }
                                };
                            }
                            return r;
                        })
                    );
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [activeOrgId, isDemoMode, fetchReviews, fetchSingleReview]);

    return {
        reviews,
        setReviews,
        isLoading,
        error,
        highlightedId,
        updateReviewStatus,
        fetchReviews
    };
};
