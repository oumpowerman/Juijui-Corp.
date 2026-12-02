import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { User } from '../types';
import { getActiveOrgIdSync, getOrgChannelName } from '../lib/tenantStorage';
import {
    QC_REVISION_ACK_EVENT,
    QC_REVISION_UPDATED_EVENT,
    acknowledgeRevisionReview,
    isReviewAcknowledgedByUser,
    isUserMemberOfTask
} from '../utils/revisionHelpers';

export interface TaskRevisionAlert {
    reviewId: string;
    taskId: string;
    taskType: 'TASK' | 'CONTENT';
    round: number;
    feedback: string;
    feedbackCategories: string[];
    reviewerId?: string | null;
    scheduledAt: Date;
    acknowledgedBy: string[];
    isAcknowledged: boolean;
}

export const useMyRevisionAlerts = (currentUser?: User | null) => {
    const [revisions, setRevisions] = useState<TaskRevisionAlert[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [activeOrgId, setActiveOrgId] = useState<string>(() => getActiveOrgIdSync());
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        const handleWorkspaceSwitch = (e: Event) => {
            const customEvent = e as CustomEvent<{ orgId?: string }>;
            setActiveOrgId(customEvent.detail?.orgId || getActiveOrgIdSync());
            setRevisions([]);
        };
        window.addEventListener('org-workspace-switched', handleWorkspaceSwitch);
        return () => window.removeEventListener('org-workspace-switched', handleWorkspaceSwitch);
    }, []);

    const fetchRevisions = useCallback(async () => {
        if (!currentUser?.id) {
            setRevisions([]);
            return;
        }

        const currentOrgId = activeOrgId || getActiveOrgIdSync();
        setIsLoading(true);
        try {
            const fullSelect =
                'id, task_id, content_id, round, status, feedback, feedback_categories, reviewer_id, scheduled_at, acknowledged_by, task:tasks(id, status, assignee_ids), content:contents(id, status, assignee_ids, idea_owner_ids, editor_ids)';
            const fallbackSelect =
                'id, task_id, content_id, round, status, feedback, feedback_categories, reviewer_id, scheduled_at, task:tasks(id, status, assignee_ids), content:contents(id, status, assignee_ids, idea_owner_ids, editor_ids)';

            let query = supabase
                .from('task_reviews')
                .select(fullSelect)
                .order('round', { ascending: false })
                .limit(300);

            if (currentOrgId) {
                query = query.eq('org_id', currentOrgId);
            }

            let { data, error } = await query;

            if (error && (error.message?.includes('acknowledged_by') || error.code === '42703')) {
                let fallbackQuery = supabase
                    .from('task_reviews')
                    .select(fallbackSelect)
                    .order('round', { ascending: false })
                    .limit(300);
                if (currentOrgId) {
                    fallbackQuery = fallbackQuery.eq('org_id', currentOrgId);
                }
                const retry = await fallbackQuery;
                data = retry.data as any;
                error = retry.error;
            }

            if (error || !Array.isArray(data)) {
                return;
            }

            // Pick strictly the LATEST review round per task/content
            const latestByTaskId = new Map<string, any>();
            for (const row of data) {
                const targetId = row.task_id || row.content_id;
                if (!targetId) continue;
                const existing = latestByTaskId.get(targetId);
                if (!existing || (row.round || 0) > (existing.round || 0)) {
                    latestByTaskId.set(targetId, row);
                }
            }

            const activeAlerts: TaskRevisionAlert[] = [];
            latestByTaskId.forEach((row, targetId) => {
                if (row.status !== 'REVISE') return;
                const source = row.content || row.task;
                if (!source) return;
                if (!isUserMemberOfTask(source, currentUser.id)) return;

                const acknowledgedBy: string[] = Array.isArray(row.acknowledged_by) ? row.acknowledged_by : [];
                const isAcknowledged = isReviewAcknowledgedByUser(
                    { id: row.id, acknowledgedBy },
                    currentUser.id
                );

                activeAlerts.push({
                    reviewId: row.id,
                    taskId: targetId,
                    taskType: row.content_id ? 'CONTENT' : 'TASK',
                    round: row.round || 1,
                    feedback: row.feedback || '',
                    feedbackCategories: Array.isArray(row.feedback_categories) ? row.feedback_categories : [],
                    reviewerId: row.reviewer_id,
                    scheduledAt: new Date(row.scheduled_at || Date.now()),
                    acknowledgedBy,
                    isAcknowledged
                });
            });

            // Unacknowledged first, then newest revision first
            activeAlerts.sort((a, b) => {
                if (a.isAcknowledged !== b.isAcknowledged) {
                    return a.isAcknowledged ? 1 : -1;
                }
                return b.scheduledAt.getTime() - a.scheduledAt.getTime();
            });

            setRevisions(activeAlerts);
        } catch (err) {
            console.warn('[useMyRevisionAlerts] Failed fetching revision alerts:', err);
        } finally {
            setIsLoading(false);
        }
    }, [currentUser?.id, activeOrgId]);

    const debouncedFetch = useCallback(() => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
            fetchRevisions();
        }, 350);
    }, [fetchRevisions]);

    useEffect(() => {
        fetchRevisions();
        if (!currentUser?.id) return;

        const handleAckEvent = (e: Event) => {
            const detail = (e as CustomEvent<{ reviewId?: string; userId?: string }>).detail;
            if (!detail?.reviewId || detail.userId !== currentUser.id) return;
            setRevisions(prev =>
                prev.map(item =>
                    item.reviewId === detail.reviewId
                        ? {
                              ...item,
                              acknowledgedBy: Array.from(new Set([...item.acknowledgedBy, currentUser.id])),
                              isAcknowledged: true
                          }
                        : item
                )
            );
        };

        const handleUpdatedEvent = () => {
            debouncedFetch();
        };

        window.addEventListener(QC_REVISION_ACK_EVENT, handleAckEvent);
        window.addEventListener(QC_REVISION_UPDATED_EVENT, handleUpdatedEvent);

        const channel = supabase
            .channel(getOrgChannelName(`my-revision-alerts-${currentUser.id}`, activeOrgId))
            .on('postgres_changes', { event: '*', schema: 'public', table: 'task_reviews' }, debouncedFetch)
            .subscribe();

        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
            window.removeEventListener(QC_REVISION_ACK_EVENT, handleAckEvent);
            window.removeEventListener(QC_REVISION_UPDATED_EVENT, handleUpdatedEvent);
            supabase.removeChannel(channel);
        };
    }, [currentUser?.id, activeOrgId, fetchRevisions, debouncedFetch]);

    const revisionMap = useMemo(() => {
        const map = new Map<string, TaskRevisionAlert>();
        revisions.forEach(r => map.set(r.taskId, r));
        return map;
    }, [revisions]);

    const unacknowledgedCount = useMemo(
        () => revisions.filter(r => !r.isAcknowledged).length,
        [revisions]
    );

    const acknowledge = useCallback(
        async (reviewId: string, taskId?: string) => {
            if (!currentUser?.id) return;
            const target = revisions.find(r => r.reviewId === reviewId);
            await acknowledgeRevisionReview(reviewId, currentUser.id, target?.acknowledgedBy || [], taskId);
        },
        [currentUser?.id, revisions]
    );

    return {
        revisions,
        revisionMap,
        unacknowledgedCount,
        isLoading,
        acknowledge,
        refresh: fetchRevisions
    };
};
