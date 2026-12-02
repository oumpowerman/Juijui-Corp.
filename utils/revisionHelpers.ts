import { supabase } from '../lib/supabase';
import { ReviewSession } from '../types';

export const QC_REVISION_ACK_EVENT = 'qc-revision-acknowledged';
export const QC_REVISION_UPDATED_EVENT = 'qc-revision-updated';

const LOCAL_ACK_STORAGE_PREFIX = 'qc_revise_ack_v1_';

function getLocalAckSet(userId?: string | null): Set<string> {
    if (!userId || typeof window === 'undefined') return new Set();
    try {
        const raw = localStorage.getItem(`${LOCAL_ACK_STORAGE_PREFIX}${userId}`);
        if (!raw) return new Set();
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? new Set(parsed.filter(Boolean)) : new Set();
    } catch {
        return new Set();
    }
}

export function markLocalRevisionAck(reviewId: string, userId?: string | null): void {
    if (!reviewId || !userId || typeof window === 'undefined') return;
    try {
        const set = getLocalAckSet(userId);
        set.add(reviewId);
        // Keep bounded to last 300 entries to avoid storage bloat
        const trimmed = Array.from(set).slice(-300);
        localStorage.setItem(`${LOCAL_ACK_STORAGE_PREFIX}${userId}`, JSON.stringify(trimmed));
    } catch {
        // Ignore storage quota errors
    }
}

export function hasLocalRevisionAck(reviewId: string, userId?: string | null): boolean {
    if (!reviewId || !userId) return false;
    return getLocalAckSet(userId).has(reviewId);
}

export function isUserMemberOfTask(
    task: {
        assigneeIds?: string[];
        ideaOwnerIds?: string[];
        editorIds?: string[];
        assignee_ids?: string[];
        idea_owner_ids?: string[];
        editor_ids?: string[];
    } | null | undefined,
    userId?: string | null
): boolean {
    if (!task || !userId) return false;
    const assignees = task.assigneeIds || task.assignee_ids || [];
    const ideaOwners = task.ideaOwnerIds || task.idea_owner_ids || [];
    const editors = task.editorIds || task.editor_ids || [];
    return (
        assignees.includes(userId) ||
        ideaOwners.includes(userId) ||
        editors.includes(userId)
    );
}

export function getLatestReviewSession(reviews?: ReviewSession[] | null): ReviewSession | null {
    if (!reviews || reviews.length === 0) return null;
    return reviews.reduce<ReviewSession | null>((latest, item) => {
        if (!latest) return item;
        if ((item.round || 0) > (latest.round || 0)) return item;
        if ((item.round || 0) === (latest.round || 0)) {
            const latestTime = latest.scheduledAt ? new Date(latest.scheduledAt).getTime() : 0;
            const itemTime = item.scheduledAt ? new Date(item.scheduledAt).getTime() : 0;
            return itemTime >= latestTime ? item : latest;
        }
        return latest;
    }, null);
}

export function isReviewAcknowledgedByUser(
    review: Pick<ReviewSession, 'id' | 'acknowledgedBy'> | null | undefined,
    userId?: string | null
): boolean {
    if (!review || !userId) return false;
    const dbAck = Array.isArray(review.acknowledgedBy) && review.acknowledgedBy.includes(userId);
    return dbAck || hasLocalRevisionAck(review.id, userId);
}

export function isUnacknowledgedRevisionForUser(
    latestReview: ReviewSession | null | undefined,
    userId?: string | null
): boolean {
    if (!latestReview || !userId) return false;
    if (latestReview.status !== 'REVISE') return false;
    return !isReviewAcknowledgedByUser(latestReview, userId);
}

export function emitRevisionUpdatedEvent(detail?: { taskId?: string; reviewId?: string }): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent(QC_REVISION_UPDATED_EVENT, { detail }));
}

export function emitRevisionAcknowledgedEvent(detail: { reviewId: string; taskId?: string; userId: string }): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent(QC_REVISION_ACK_EVENT, { detail }));
}

/**
 * Records per-user acknowledgment for a rejected (REVISE) review round.
 * Persists optimistically to localStorage + fires cross-component event,
 * then updates public.task_reviews.acknowledged_by in Supabase with graceful fallback
 * if the database migration has not yet been applied.
 */
export async function acknowledgeRevisionReview(
    reviewId: string,
    userId: string,
    existingAckIds: string[] = [],
    taskId?: string
): Promise<{ ok: boolean; acknowledgedBy: string[] }> {
    if (!reviewId || !userId) {
        return { ok: false, acknowledgedBy: existingAckIds };
    }

    const mergedAckIds = Array.from(new Set([...(existingAckIds || []), userId]));

    // 1. Instant local persistence + cross-component broadcast
    markLocalRevisionAck(reviewId, userId);
    emitRevisionAcknowledgedEvent({ reviewId, taskId, userId });

    // 2. Persist to Supabase (read latest array first to avoid concurrent overwrite)
    try {
        const { data: currentRow, error: readErr } = await supabase
            .from('task_reviews')
            .select('acknowledged_by')
            .eq('id', reviewId)
            .maybeSingle();

        if (readErr) {
            // Gracefully tolerate missing column before SQL migration is executed
            if (readErr.message?.includes('acknowledged_by') || readErr.code === '42703') {
                return { ok: true, acknowledgedBy: mergedAckIds };
            }
            console.warn('[revisionHelpers] Failed reading acknowledged_by:', readErr.message);
            return { ok: true, acknowledgedBy: mergedAckIds };
        }

        const serverAckIds = Array.isArray((currentRow as any)?.acknowledged_by)
            ? ((currentRow as any).acknowledged_by as string[])
            : [];
        const finalAckIds = Array.from(new Set([...serverAckIds, ...mergedAckIds]));

        const { error: updateErr } = await supabase
            .from('task_reviews')
            .update({
                acknowledged_by: finalAckIds,
                acknowledged_at: new Date().toISOString()
            })
            .eq('id', reviewId);

        if (updateErr && !updateErr.message?.includes('acknowledged_by') && updateErr.code !== '42703') {
            console.warn('[revisionHelpers] Failed updating acknowledged_by:', updateErr.message);
        }

        return { ok: true, acknowledgedBy: finalAckIds };
    } catch (err) {
        console.warn('[revisionHelpers] Exception during acknowledgeRevisionReview:', err);
        return { ok: true, acknowledgedBy: mergedAckIds };
    }
}
