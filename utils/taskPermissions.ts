import { Task, User } from '../types';

/**
 * Checks whether the current user is allowed to delete a task or content item.
 * Allowed roles:
 * - Organization ADMIN
 * - Any user assigned to the task (assigneeIds, ideaOwnerIds, or editorIds)
 */
export function canDeleteTask(
    task: Pick<Task, 'assigneeIds' | 'ideaOwnerIds' | 'editorIds' | 'type'> | null | undefined,
    currentUser: User | null | undefined
): boolean {
    if (!task || !currentUser) return false;
    if (currentUser.role === 'ADMIN') return true;

    const uid = currentUser.id;
    if (!uid) return false;

    const assignees = task.assigneeIds || [];
    const ideaOwners = task.ideaOwnerIds || [];
    const editors = task.editorIds || [];

    return assignees.includes(uid) || ideaOwners.includes(uid) || editors.includes(uid);
}
