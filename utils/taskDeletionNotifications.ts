import { format, isValid } from 'date-fns';
import { th } from 'date-fns/locale';
import { Task, User } from '../types';
import { fetchOrgAdminIds, insertAndDispatchNotifications } from './pushDispatcher';

export interface DispatchTaskDeletedParams {
    taskId: string;
    resolvedType: 'CONTENT' | 'TASK';
    taskSnapshot?: Task | null;
    reason: string;
    actor?: User | null;
    allUsers?: User[];
}

/**
 * Dispatches multi-channel deletion alerts to all active Organization Admins (excluding self):
 * 1. In-App Notification (with full deletion snapshot in metadata — zero dead links)
 * 2. Mobile/Desktop Web Push (/api/push/send)
 * 3. Private LINE DM via Supabase push-to-line Edge Function trigger (profiles.line_user_id)
 */
export async function dispatchTaskDeletedAdminAlert({
    taskId,
    resolvedType,
    taskSnapshot,
    reason,
    actor,
    allUsers = [],
}: DispatchTaskDeletedParams): Promise<number> {
    const adminIds = await fetchOrgAdminIds(actor?.id || null);
    if (adminIds.length === 0) return 0;

    const actorName = actor?.name || 'สมาชิกในทีม';
    const resolvedTitle = taskSnapshot?.title || 'ไม่ระบุชื่องาน';
    const typeLabel = resolvedType === 'CONTENT' ? 'คอนเทนต์' : 'งานทั่วไป';

    let deadlineIso: string | null = null;
    let deadlineDisplay = 'ไม่ระบุกำหนดส่ง';
    if (taskSnapshot?.endDate) {
        const parsedDate =
            taskSnapshot.endDate instanceof Date
                ? taskSnapshot.endDate
                : new Date(taskSnapshot.endDate);
        if (isValid(parsedDate)) {
            deadlineIso = parsedDate.toISOString();
            deadlineDisplay = format(parsedDate, 'd MMM yyyy', { locale: th });
        }
    }

    const involvedIds = Array.from(
        new Set([
            ...(taskSnapshot?.assigneeIds || []),
            ...(taskSnapshot?.ideaOwnerIds || []),
            ...(taskSnapshot?.editorIds || []),
        ])
    );

    const assigneeNames = involvedIds
        .map((uid) => allUsers.find((u) => u.id === uid)?.name)
        .filter((name): name is string => Boolean(name));

    const deletedAt = new Date().toISOString();

    const rows = adminIds.map((adminId) => ({
        user_id: adminId,
        type: 'TASK_DELETED',
        title: `🗑️ มีการลบ${typeLabel}: ${resolvedTitle}`,
        message: `${actorName} ลบงานออก • เหตุผล: ${reason}`,
        related_id: null,
        link_path: null,
        is_read: false,
        metadata: {
            deletedTaskId: taskId,
            taskTitle: resolvedTitle,
            taskType: resolvedType,
            taskTypeLabel: typeLabel,
            reason,
            deletedById: actor?.id || null,
            deletedByName: actorName,
            deletedByAvatar: actor?.avatarUrl || null,
            originalDeadline: deadlineIso,
            originalDeadlineLabel: deadlineDisplay,
            assigneeNames,
            deletedAt,
        },
    }));

    await insertAndDispatchNotifications(rows, {
        category: 'TASK_DELETED',
        senderId: actor?.id || null,
    });

    return adminIds.length;
}
