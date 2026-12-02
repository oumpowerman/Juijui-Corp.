import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { ReviewSession, ReviewStatus, Task } from '../types';
import { useToast } from '../context/ToastContext';

interface UseQuickReviewSessionParams {
    taskId: string | null;
    tasks: Task[];
    isOpen: boolean;
}

const mapReviewRow = (r: any, authoritativeTask?: Task): ReviewSession | null => {
    const sourceData = r.tasks || r.contents;
    if (!sourceData && !authoritativeTask) return null;

    const fallbackTask: Task | undefined = sourceData
        ? ({
              id: sourceData.id,
              title: sourceData.title,
              description: sourceData.description || '',
              status: sourceData.status,
              channelId: sourceData.channel_id,
              startDate: sourceData.start_date ? new Date(sourceData.start_date) : new Date(),
              endDate: sourceData.end_date ? new Date(sourceData.end_date) : new Date(),
              assigneeIds: sourceData.assignee_ids || [],
              ideaOwnerIds: sourceData.idea_owner_ids || [],
              editorIds: sourceData.editor_ids || [],
              assigneeType: sourceData.assignee_type,
              type: r.contents ? 'CONTENT' : 'TASK',
              assets: sourceData.assets || [],
              targetPosition: sourceData.target_position,
              caution: sourceData.caution,
              importance: sourceData.importance,
              difficulty: sourceData.difficulty || 'MEDIUM',
              estimatedHours: sourceData.estimated_hours || 0,
              sla_revert_count: sourceData.sla_revert_count || 0
          } as Task)
        : undefined;

    // Prefer fresh DB row fields while preserving enriched fields from TaskContext when available
    const mergedTask: Task | undefined = fallbackTask
        ? {
              ...(authoritativeTask || ({} as Task)),
              ...fallbackTask,
              assets:
                  Array.isArray(fallbackTask.assets) && fallbackTask.assets.length > 0
                      ? fallbackTask.assets
                      : authoritativeTask?.assets || []
          }
        : authoritativeTask;

    return {
        id: r.id,
        taskId: r.task_id || r.content_id,
        round: r.round,
        scheduledAt: new Date(r.scheduled_at),
        reviewerId: r.reviewer_id,
        status: r.status,
        feedback: r.feedback,
        isCompleted: r.is_completed,
        submissionNotes: r.submission_notes,
        qualityScore: r.quality_score,
        feedbackCategories: r.feedback_categories || [],
        submissionAssetUrl: r.submission_asset_url,
        manualBonus: r.manual_bonus,
        acknowledgedBy: Array.isArray(r.acknowledged_by) ? r.acknowledged_by : [],
        acknowledgedAt: r.acknowledged_at ? new Date(r.acknowledged_at) : undefined,
        task: mergedTask
    };
};

export const useQuickReviewSession = ({ taskId, tasks, isOpen }: UseQuickReviewSessionParams) => {
    const { showToast } = useToast();
    const [review, setReview] = useState<ReviewSession | null>(null);
    const [fallbackTask, setFallbackTask] = useState<Task | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [notFound, setNotFound] = useState(false);

    const fetchLatestReview = useCallback(async () => {
        if (!taskId) return;
        setIsLoading(true);
        setNotFound(false);

        try {
            const authoritativeTask = tasks.find(t => t.id === taskId);

            // 1. Query latest review session for either task_id or content_id
            const { data: reviewRows, error } = await supabase
                .from('task_reviews')
                .select(`
                    *,
                    tasks (*),
                    contents (*)
                `)
                .or(`task_id.eq.${taskId},content_id.eq.${taskId}`)
                .order('round', { ascending: false })
                .limit(1);

            if (error) throw error;

            if (reviewRows && reviewRows.length > 0) {
                const mapped = mapReviewRow(reviewRows[0], authoritativeTask);
                if (mapped) {
                    setReview(mapped);
                    setFallbackTask(mapped.task || null);
                    return;
                }
            }

            // 2. Fallback: No review record found (e.g., task exists without review or was deleted)
            setReview(null);
            if (authoritativeTask) {
                setFallbackTask(authoritativeTask);
                return;
            }

            // Check tasks and contents directly for cold-start safety
            const [{ data: taskRow }, { data: contentRow }] = await Promise.all([
                supabase.from('tasks').select('*').eq('id', taskId).maybeSingle(),
                supabase.from('contents').select('*').eq('id', taskId).maybeSingle()
            ]);

            const raw = taskRow || contentRow;
            if (raw) {
                setFallbackTask({
                    id: raw.id,
                    title: raw.title,
                    description: raw.description || '',
                    status: raw.status,
                    channelId: raw.channel_id,
                    startDate: raw.start_date ? new Date(raw.start_date) : new Date(),
                    endDate: raw.end_date ? new Date(raw.end_date) : new Date(),
                    assigneeIds: raw.assignee_ids || [],
                    ideaOwnerIds: raw.idea_owner_ids || [],
                    editorIds: raw.editor_ids || [],
                    assigneeType: raw.assignee_type,
                    type: contentRow ? 'CONTENT' : 'TASK',
                    assets: raw.assets || [],
                    caution: raw.caution,
                    importance: raw.importance,
                    difficulty: raw.difficulty || 'MEDIUM',
                    estimatedHours: raw.estimated_hours || 0,
                    sla_revert_count: raw.sla_revert_count || 0
                } as Task);
            } else {
                setFallbackTask(null);
                setNotFound(true);
            }
        } catch (err) {
            console.error('[useQuickReviewSession] Failed to fetch latest review:', err);
            setNotFound(true);
        } finally {
            setIsLoading(false);
        }
    }, [taskId, tasks]);

    useEffect(() => {
        if (isOpen && taskId) {
            fetchLatestReview();
        } else if (!isOpen) {
            setReview(null);
            setFallbackTask(null);
            setNotFound(false);
        }
    }, [isOpen, taskId, fetchLatestReview]);

    // Concurrency-safe check before committing a review decision
    const verifyReviewStillPending = useCallback(async (reviewId: string): Promise<boolean> => {
        const { data, error } = await supabase
            .from('task_reviews')
            .select('status')
            .eq('id', reviewId)
            .single();

        if (error) {
            console.error('[useQuickReviewSession] Status verify failed:', error);
            return false;
        }
        return data?.status === 'PENDING';
    }, []);

    // Compatible updateReviewStatus callback for useQualityActions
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
            const payload: any = {
                status,
                feedback,
                is_completed: status === 'PASSED',
                quality_score: qualityScore,
                feedback_categories: categories,
                manual_bonus: manualBonus
            };
            if (reviewerId) payload.reviewer_id = reviewerId;

            const { error } = await supabase
                .from('task_reviews')
                .update(payload)
                .eq('id', reviewId);

            if (error) {
                showToast('อัปเดตผลการตรวจไม่สำเร็จ: ' + error.message, 'error');
                throw error;
            }

            setReview(prev =>
                prev && prev.id === reviewId
                    ? {
                          ...prev,
                          status,
                          feedback,
                          isCompleted: status === 'PASSED',
                          reviewerId: reviewerId || prev.reviewerId,
                          qualityScore: qualityScore ?? prev.qualityScore,
                          feedbackCategories: categories ?? prev.feedbackCategories,
                          manualBonus: manualBonus ?? prev.manualBonus
                      }
                    : prev
            );

            showToast(
                status === 'PASSED' ? 'อนุมัติงานแล้ว! ✅' : 'ส่งกลับแก้ไขแล้ว 🛠️',
                status === 'PASSED' ? 'success' : 'warning'
            );
        },
        [showToast]
    );

    return {
        review,
        task: review?.task || fallbackTask,
        isLoading,
        notFound,
        refetch: fetchLatestReview,
        verifyReviewStillPending,
        updateReviewStatus
    };
};
