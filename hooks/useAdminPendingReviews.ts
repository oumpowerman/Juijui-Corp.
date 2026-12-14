import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { isPast, isSameDay } from 'date-fns';
import { ReviewSession, ReviewStatus, Task, User } from '../types';
import { useReviews } from './useReviews';
import { useDemoSandbox } from '../context/DemoSandboxContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';

export type PendingReviewScope = 'ALL' | 'MINE';

export interface EnrichedPendingReview extends ReviewSession {
    task: Task;
    isOverdue: boolean;
    isNewArrival: boolean;
    arrivedAt?: number;
}

interface UseAdminPendingReviewsParams {
    tasks: Task[];
    currentUser: User;
}

const NEW_ARRIVAL_HIGHLIGHT_MS = 10_000;

const buildDemoPendingReviews = (tasks: Task[], currentUserId: string): ReviewSession[] => {
    const candidates = tasks.filter(
        t => t.status !== 'DONE' && t.status !== 'CANCELLED' && t.status !== 'PUBLISHED'
    );
    const selected = (candidates.length > 0 ? candidates : tasks).slice(0, 2);
    const now = Date.now();

    return selected.map((task, idx) => ({
        id: `demo-pending-review-${task.id}`,
        taskId: task.id,
        round: idx === 0 ? 1 : 2,
        scheduledAt: new Date(now - idx * 35 * 60 * 1000),
        createdAt: new Date(now - (idx === 0 ? 4 : 35) * 60 * 1000),
        reviewerId: idx === 0 ? currentUserId : null,
        status: 'PENDING' as ReviewStatus,
        isCompleted: false,
        submissionNotes:
            idx === 0
                ? 'ส่งตรวจรอบแรกเรียบร้อยครับ ปรับโทนสีและข้อความตามบรีฟแล้ว'
                : 'แก้ไขรายละเอียดตามคอมเมนต์รอบก่อนหน้า พร้อมตรวจสอบไฟล์แนบครับ',
        submissionAssetUrl: task.assets?.[0]?.url,
        task
    }));
};

export const useAdminPendingReviews = ({ tasks, currentUser }: UseAdminPendingReviewsParams) => {
    const { reviews, setReviews, isLoading, error, updateReviewStatus, fetchReviews } = useReviews();
    const { isDemoMode } = useDemoSandbox();
    const { showToast } = useToast();

    const [scope, setScope] = useState<PendingReviewScope>('ALL');
    const [newlyArrivedMap, setNewlyArrivedMap] = useState<Record<string, number>>({});
    const [demoReviews, setDemoReviews] = useState<ReviewSession[]>([]);

    const hasSeededDemoRef = useRef(false);
    const hasInitializedKnownRef = useRef(false);
    const knownPendingIdsRef = useRef<Set<string>>(new Set());
    const highlightTimersRef = useRef<Record<string, number>>({});

    // Seed realistic in-memory demo pending submissions once when Demo Mode is active
    useEffect(() => {
        if (!isDemoMode) {
            hasSeededDemoRef.current = false;
            setDemoReviews([]);
            return;
        }
        if (!hasSeededDemoRef.current && tasks.length > 0) {
            hasSeededDemoRef.current = true;
            setDemoReviews(buildDemoPendingReviews(tasks, currentUser.id));
        }
    }, [isDemoMode, tasks, currentUser.id]);

    // Reset arrival tracking cleanly on workspace switch
    useEffect(() => {
        const handleWorkspaceSwitch = () => {
            hasInitializedKnownRef.current = false;
            knownPendingIdsRef.current = new Set();
            Object.values(highlightTimersRef.current).forEach(timerId => window.clearTimeout(timerId));
            highlightTimersRef.current = {};
            setNewlyArrivedMap({});
        };

        window.addEventListener('org-workspace-switched', handleWorkspaceSwitch);
        return () => {
            window.removeEventListener('org-workspace-switched', handleWorkspaceSwitch);
        };
    }, []);

    // Cleanup timers on unmount
    useEffect(() => {
        return () => {
            Object.values(highlightTimersRef.current).forEach(timerId => window.clearTimeout(timerId));
            highlightTimersRef.current = {};
        };
    }, []);

    const sourceReviews = isDemoMode ? demoReviews : reviews;

    // 1. Re-hydrate with authoritative TaskContext data, deduplicate latest round per task, filter PENDING
    const pendingReviews = useMemo<EnrichedPendingReview[]>(() => {
        const latestByTask = new Map<string, ReviewSession>();

        sourceReviews.forEach(r => {
            const authoritativeTask = tasks.find(t => t.id === r.taskId) || r.task;
            if (!authoritativeTask) return;

            const enriched: ReviewSession = {
                ...r,
                task: authoritativeTask
            };

            const existing = latestByTask.get(r.taskId);
            if (!existing || r.round > existing.round) {
                latestByTask.set(r.taskId, enriched);
            }
        });

        const today = new Date();
        const items: EnrichedPendingReview[] = [];

        latestByTask.forEach(r => {
            if (r.status !== 'PENDING' || !r.task) return;
            const overdue = isPast(r.scheduledAt) && !isSameDay(r.scheduledAt, today);
            const arrivedAt = newlyArrivedMap[r.id];

            items.push({
                ...r,
                task: r.task,
                isOverdue: overdue,
                isNewArrival: Boolean(arrivedAt),
                arrivedAt
            });
        });

        // Sort priority: Realtime new arrivals first -> Overdue -> Most recently submitted
        return items.sort((a, b) => {
            if (a.isNewArrival !== b.isNewArrival) {
                return a.isNewArrival ? -1 : 1;
            }
            if (a.arrivedAt && b.arrivedAt && a.arrivedAt !== b.arrivedAt) {
                return b.arrivedAt - a.arrivedAt;
            }
            if (a.isOverdue !== b.isOverdue) {
                return a.isOverdue ? -1 : 1;
            }
            const timeA = (a.createdAt || a.scheduledAt).getTime();
            const timeB = (b.createdAt || b.scheduledAt).getTime();
            return timeB - timeA;
        });
    }, [sourceReviews, tasks, newlyArrivedMap]);

    // 2. Detect brand-new realtime submissions arriving AFTER initial dashboard load
    useEffect(() => {
        if (isLoading || isDemoMode) return;

        const currentIds = new Set(pendingReviews.map(r => r.id));

        if (!hasInitializedKnownRef.current) {
            knownPendingIdsRef.current = currentIds;
            hasInitializedKnownRef.current = true;
            return;
        }

        const freshArrivals = pendingReviews.filter(r => !knownPendingIdsRef.current.has(r.id));
        if (freshArrivals.length > 0) {
            const now = Date.now();
            setNewlyArrivedMap(prev => {
                const next = { ...prev };
                freshArrivals.forEach(item => {
                    next[item.id] = now;
                });
                return next;
            });

            freshArrivals.forEach(item => {
                if (highlightTimersRef.current[item.id]) {
                    window.clearTimeout(highlightTimersRef.current[item.id]);
                }
                highlightTimersRef.current[item.id] = window.setTimeout(() => {
                    setNewlyArrivedMap(prev => {
                        if (!(item.id in prev)) return prev;
                        const next = { ...prev };
                        delete next[item.id];
                        return next;
                    });
                    delete highlightTimersRef.current[item.id];
                }, NEW_ARRIVAL_HIGHLIGHT_MS);
            });

            const firstTitle = freshArrivals[0].task.title;
            const toastText =
                freshArrivals.length === 1
                    ? `มีงานส่งตรวจใหม่: "${firstTitle}"`
                    : `มีงานส่งตรวจใหม่ ${freshArrivals.length} รายการ`;
            showToast(toastText, 'info');
        }

        knownPendingIdsRef.current = currentIds;
    }, [pendingReviews, isLoading, isDemoMode, showToast]);

    const dismissHighlight = useCallback((reviewId: string) => {
        if (highlightTimersRef.current[reviewId]) {
            window.clearTimeout(highlightTimersRef.current[reviewId]);
            delete highlightTimersRef.current[reviewId];
        }
        setNewlyArrivedMap(prev => {
            if (!(reviewId in prev)) return prev;
            const next = { ...prev };
            delete next[reviewId];
            return next;
        });
    }, []);

    // Concurrency guard before committing Pass/Revise from quick action
    const verifyReviewStillPending = useCallback(
        async (reviewId: string): Promise<boolean> => {
            if (isDemoMode) {
                return demoReviews.some(r => r.id === reviewId && r.status === 'PENDING');
            }
            const { data, error: verifyError } = await supabase
                .from('task_reviews')
                .select('status')
                .eq('id', reviewId)
                .single();

            if (verifyError) {
                console.error('[useAdminPendingReviews] verifyReviewStillPending failed:', verifyError);
                return false;
            }
            return data?.status === 'PENDING';
        },
        [isDemoMode, demoReviews]
    );

    const markReviewResolvedLocally = useCallback(
        (reviewId: string, nextStatus: ReviewStatus) => {
            dismissHighlight(reviewId);
            if (isDemoMode) {
                setDemoReviews(prev =>
                    prev.map(r =>
                        r.id === reviewId
                            ? { ...r, status: nextStatus, isCompleted: nextStatus === 'PASSED' }
                            : r
                    )
                );
                return;
            }
            setReviews(prev =>
                prev.map(r =>
                    r.id === reviewId
                        ? { ...r, status: nextStatus, isCompleted: nextStatus === 'PASSED' }
                        : r
                )
            );
        },
        [dismissHighlight, isDemoMode, setReviews]
    );

    const effectiveUpdateReviewStatus = useCallback(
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
                markReviewResolvedLocally(reviewId, status);
                showToast(
                    status === 'PASSED'
                        ? 'อนุมัติงานผ่านเรียบร้อย! (โหมดทดลอง)'
                        : 'ส่งกลับแก้ไขเรียบร้อยแล้ว (โหมดทดลอง)',
                    status === 'PASSED' ? 'success' : 'warning'
                );
                return;
            }
            await updateReviewStatus(
                reviewId,
                status,
                feedback,
                reviewerId,
                qualityScore,
                categories,
                manualBonus
            );
            dismissHighlight(reviewId);
        },
        [isDemoMode, markReviewResolvedLocally, showToast, updateReviewStatus, dismissHighlight]
    );

    const myPendingCount = useMemo(
        () => pendingReviews.filter(r => r.reviewerId === currentUser.id).length,
        [pendingReviews, currentUser.id]
    );

    const overdueCount = useMemo(
        () => pendingReviews.filter(r => r.isOverdue).length,
        [pendingReviews]
    );

    const newArrivalCount = useMemo(
        () => pendingReviews.filter(r => r.isNewArrival).length,
        [pendingReviews]
    );

    const filteredReviews = useMemo(() => {
        if (scope === 'MINE') {
            return pendingReviews.filter(r => r.reviewerId === currentUser.id);
        }
        return pendingReviews;
    }, [pendingReviews, scope, currentUser.id]);

    return {
        pendingReviews,
        filteredReviews,
        totalPendingCount: pendingReviews.length,
        myPendingCount,
        overdueCount,
        newArrivalCount,
        scope,
        setScope,
        isLoading: isDemoMode ? false : isLoading,
        error: isDemoMode ? null : error,
        isDemoMode,
        dismissHighlight,
        verifyReviewStillPending,
        markReviewResolvedLocally,
        updateReviewStatus: effectiveUpdateReviewStatus,
        refetch: () => fetchReviews(false)
    };
};
