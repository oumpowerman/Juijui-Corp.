
import { useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { emitRevisionUpdatedEvent } from '../utils/revisionHelpers';
import { Task, TaskLog, TaskLogChange, User, MasterOption, Channel, StorageConfig } from '../types';
import { useToast } from '../context/ToastContext';
import { isTaskCompleted } from '../constants';
import { useGamification } from './useGamification';
import { useTaskContext } from '../context/TaskContext';
import { format, isValid } from 'date-fns';

import { sponsorshipService } from '../services/sponsorshipService';
import { insertAndDispatchNotifications, fetchOrgAdminIds } from '../utils/pushDispatcher';
import { dispatchTaskAssignmentNotifications } from '../utils/assignmentNotifications';
import { useUserSession } from '../context/UserSessionContext';
import { useGlobalDialog } from '../context/GlobalDialogContext';
import { canDeleteTask } from '../utils/taskPermissions';
import { dispatchTaskDeletedAdminAlert } from '../utils/taskDeletionNotifications';
import { getActiveOrgIdSync } from '../lib/tenantStorage';
import {
    OPTIONAL_CONTENT_PROJECT_COLUMNS,
    OPTIONAL_TASK_PROJECT_COLUMNS,
    buildScopedUpdatePayload,
    detectMissingColumnsFromError,
    mergePartialTaskOntoFull,
    mergeTaskStatePreservingDetails,
} from '../lib/taskSchema';

// --- 1. SMART DIFF CONFIGURATION ---

export interface SmartDiffContext {
    users: User[];
    masterOptions: MasterOption[];
    channels: Channel[];
    storageConfigs?: StorageConfig[];
}

export interface SmartDiffResult {
    textDiffs: string[];
    structuredChanges: TaskLogChange[];
}

const TASK_FIELD_META: Record<string, { 
    label: string; 
    type: 'TEXT' | 'DATE' | 'USER_ARRAY' | 'ARRAY' | 'STATUS' | 'MASTER' | 'CHANNEL' | 'MONEY' | 'STORAGE_HUB';
    category: 'STATUS_QC' | 'PEOPLE' | 'DATES' | 'FILES_STORAGE' | 'GENERAL';
}> = {
    // Core
    title: { label: 'ชื่องาน', type: 'TEXT', category: 'GENERAL' },
    description: { label: 'รายละเอียด', type: 'TEXT', category: 'GENERAL' },
    status: { label: 'สถานะ', type: 'STATUS', category: 'STATUS_QC' },
    priority: { label: 'ความสำคัญ', type: 'TEXT', category: 'GENERAL' },
    remark: { label: 'หมายเหตุ', type: 'TEXT', category: 'GENERAL' },
    
    // Storage / Local Path
    localPath: { label: 'ที่อยู่ไฟล์ (Local Path)', type: 'TEXT', category: 'FILES_STORAGE' },
    driveLabel: { label: 'ป้ายชื่อ Drive', type: 'TEXT', category: 'FILES_STORAGE' },
    storageHubId: { label: 'Storage Hub', type: 'STORAGE_HUB', category: 'FILES_STORAGE' },
    
    // Dates
    startDate: { label: 'วันเริ่ม', type: 'DATE', category: 'DATES' },
    endDate: { label: 'กำหนดส่ง', type: 'DATE', category: 'DATES' },
    
    // People
    assigneeIds: { label: 'ผู้รับผิดชอบ', type: 'USER_ARRAY', category: 'PEOPLE' },
    ideaOwnerIds: { label: 'เจ้าของไอเดีย', type: 'USER_ARRAY', category: 'PEOPLE' },
    editorIds: { label: 'คนตัดต่อ', type: 'USER_ARRAY', category: 'PEOPLE' },

    // Content Specific
    channelId: { label: 'ช่องทาง', type: 'CHANNEL', category: 'GENERAL' },
    contentFormats: { label: 'รูปแบบ', type: 'ARRAY', category: 'GENERAL' },
    pillar: { label: 'แกนเนื้อหา', type: 'MASTER', category: 'GENERAL' },
    category: { label: 'หมวดหมู่', type: 'MASTER', category: 'GENERAL' },
    targetPlatforms: { label: 'แพลตฟอร์ม', type: 'ARRAY', category: 'GENERAL' },
    
    // Production
    shootDate: { label: 'วันถ่ายทำ', type: 'DATE', category: 'DATES' },
    shootLocation: { label: 'สถานที่ถ่าย', type: 'TEXT', category: 'DATES' },
    shootTimeStart: { label: 'เวลาเริ่มถ่าย', type: 'TEXT', category: 'DATES' },
    shootTimeEnd: { label: 'เวลาเลิกถ่าย', type: 'TEXT', category: 'DATES' },
    shootNotes: { label: 'หมายเหตุการถ่าย', type: 'TEXT', category: 'DATES' },
    
    // Gamification
    difficulty: { label: 'ความยาก', type: 'TEXT', category: 'GENERAL' },
    estimatedHours: { label: 'เวลาที่ประเมิน', type: 'TEXT', category: 'GENERAL' },
    
    // Sponsorship
    isSponsored: { label: 'สถานะสปอนเซอร์', type: 'TEXT', category: 'GENERAL' },
    dealValue: { label: 'ยอดเงินดีล', type: 'MONEY', category: 'GENERAL' },
    requirements: { label: 'เงื่อนไขสปอนเซอร์', type: 'TEXT', category: 'GENERAL' }
};

// --- 2. HELPER FUNCTIONS ---

const formatDateVal = (date: Date | string | undefined) => {
    if (!date) return '-';
    const d = new Date(date);
    return isValid(d) ? format(d, 'dd/MM/yyyy') : '-';
};

const getMasterLabel = (key: string | undefined, options: MasterOption[]) => {
    if (!key) return '-';
    return options.find(o => o.key === key)?.label || key;
};

const getChannelName = (id: string | undefined, channels: Channel[]) => {
    if (!id) return '-';
    return channels.find(c => c.id === id)?.name || 'Unknown Channel';
};

const getUserNames = (ids: string[], users: User[]) => {
    return ids.map(id => users.find(u => u.id === id)?.name || 'Unknown');
};

const generateSmartDiff = (oldTask: Task, newTask: Task, context?: SmartDiffContext): SmartDiffResult => {
    const textDiffs: string[] = [];
    const structuredChanges: TaskLogChange[] = [];

    const users = context?.users || [];
    const masterOptions = context?.masterOptions || [];
    const channels = context?.channels || [];
    const storageConfigs = context?.storageConfigs || [];

    // 1. Standard Fields from TASK_FIELD_META
    Object.entries(TASK_FIELD_META).forEach(([key, config]) => {
        const oldVal = (oldTask as any)[key];
        const newVal = (newTask as any)[key];

        // Skip if both are empty/null/undefined
        if ((!oldVal && !newVal) || (Array.isArray(oldVal) && oldVal.length === 0 && (!newVal || newVal.length === 0))) {
            return;
        }

        let isDifferent = false;
        let changeText = '';
        let oldDisplay = '';
        let newDisplay = '';

        switch (config.type) {
            case 'TEXT':
            case 'STATUS':
            case 'MASTER':
            case 'CHANNEL':
            case 'MONEY':
                if (String(oldVal || '') !== String(newVal || '')) {
                    isDifferent = true;
                    oldDisplay = String(oldVal || '-');
                    newDisplay = String(newVal || '-');

                    if (config.type === 'STATUS' || config.type === 'MASTER') {
                        oldDisplay = getMasterLabel(oldVal, masterOptions);
                        newDisplay = getMasterLabel(newVal, masterOptions);
                    } else if (config.type === 'CHANNEL') {
                        oldDisplay = getChannelName(oldVal, channels);
                        newDisplay = getChannelName(newVal, channels);
                    }

                    if (key === 'description') {
                        changeText = `${config.label}มีการแก้ไข`;
                    } else {
                        changeText = `${config.label}: ${oldDisplay} -> ${newDisplay}`;
                    }

                    structuredChanges.push({
                        field: key,
                        label: config.label,
                        old: oldDisplay,
                        new: newDisplay,
                        category: config.category
                    });
                }
                break;

            case 'STORAGE_HUB':
                if (String(oldVal || '') !== String(newVal || '')) {
                    isDifferent = true;
                    const oldHub = storageConfigs.find(c => c.id === oldVal)?.label || String(oldVal || '-');
                    const newHub = storageConfigs.find(c => c.id === newVal)?.label || String(newVal || '-');
                    oldDisplay = oldHub;
                    newDisplay = newHub;
                    changeText = `${config.label}: ${oldHub} -> ${newHub}`;

                    structuredChanges.push({
                        field: key,
                        label: config.label,
                        old: oldDisplay,
                        new: newDisplay,
                        category: config.category
                    });
                }
                break;

            case 'DATE':
                const tOld = oldVal ? new Date(oldVal).getTime() : 0;
                const tNew = newVal ? new Date(newVal).getTime() : 0;
                if (tOld !== tNew) {
                    isDifferent = true;
                    oldDisplay = formatDateVal(oldVal);
                    newDisplay = formatDateVal(newVal);
                    changeText = `${config.label}: ${oldDisplay} -> ${newDisplay}`;

                    structuredChanges.push({
                        field: key,
                        label: config.label,
                        old: oldDisplay,
                        new: newDisplay,
                        category: config.category
                    });
                }
                break;

            case 'USER_ARRAY':
            case 'ARRAY':
                const arrOld = Array.isArray(oldVal) ? oldVal : [];
                const arrNew = Array.isArray(newVal) ? newVal : [];
                
                const sortedOld = [...arrOld].sort();
                const sortedNew = [...arrNew].sort();
                
                if (JSON.stringify(sortedOld) !== JSON.stringify(sortedNew)) {
                    isDifferent = true;
                    
                    const added = arrNew.filter((x: any) => !arrOld.includes(x));
                    const removed = arrOld.filter((x: any) => !arrNew.includes(x));
                    
                    let diffParts: string[] = [];
                    let addedNames = '';
                    let removedNames = '';
                    
                    if (config.type === 'USER_ARRAY') {
                        if (added.length > 0) {
                            addedNames = getUserNames(added, users).join(', ');
                            diffParts.push(`+${addedNames}`);
                        }
                        if (removed.length > 0) {
                            removedNames = getUserNames(removed, users).join(', ');
                            diffParts.push(`-${removedNames}`);
                        }
                    } else {
                        if (added.length > 0) {
                            addedNames = added.join(', ');
                            diffParts.push(`+${addedNames}`);
                        }
                        if (removed.length > 0) {
                            removedNames = removed.join(', ');
                            diffParts.push(`-${removedNames}`);
                        }
                    }

                    changeText = `${config.label}: ${diffParts.join(' | ')}`;

                    structuredChanges.push({
                        field: key,
                        label: config.label,
                        old: removedNames ? `-${removedNames}` : undefined,
                        new: addedNames ? `+${addedNames}` : undefined,
                        category: config.category
                    });
                }
                break;
        }

        if (isDifferent && changeText) {
            textDiffs.push(changeText);
        }
    });

    // 2. Compare Assets (Added / Removed)
    const oldAssets = (oldTask.assets || []).map(a => a.name || 'ไฟล์แนบ');
    const newAssets = (newTask.assets || []).map(a => a.name || 'ไฟล์แนบ');
    const addedAssets = newAssets.filter(name => !oldAssets.includes(name));
    const removedAssets = oldAssets.filter(name => !newAssets.includes(name));

    if (addedAssets.length > 0 || removedAssets.length > 0) {
        const parts: string[] = [];
        if (addedAssets.length > 0) parts.push(`+${addedAssets.join(', ')}`);
        if (removedAssets.length > 0) parts.push(`-${removedAssets.join(', ')}`);
        textDiffs.push(`ไฟล์แนบ: ${parts.join(' | ')}`);

        structuredChanges.push({
            field: 'assets',
            label: 'ไฟล์แนบ',
            old: removedAssets.length > 0 ? `-${removedAssets.join(', ')}` : undefined,
            new: addedAssets.length > 0 ? `+${addedAssets.join(', ')}` : undefined,
            category: 'FILES_STORAGE'
        });
    }

    // 3. Compare Sub-Checklist Progress
    const oldProg = oldTask.subChecklistProgress || {};
    const newProg = newTask.subChecklistProgress || {};
    const allProgKeys = Array.from(new Set([...Object.keys(oldProg), ...Object.keys(newProg)]));
    const checklistDiffs: string[] = [];

    allProgKeys.forEach(k => {
        const wasDone = !!oldProg[k];
        const isDone = !!newProg[k];
        if (wasDone !== isDone) {
            const stepLabel = masterOptions.find(o => o.key === k)?.label || k;
            if (isDone) {
                checklistDiffs.push(`✅ เสร็จ: ${stepLabel}`);
                structuredChanges.push({
                    field: `checklist_${k}`,
                    label: `ขั้นตอนย่อย: ${stepLabel}`,
                    old: 'ยังไม่เสร็จ',
                    new: 'เสร็จสมบูรณ์',
                    category: 'STATUS_QC'
                });
            } else {
                checklistDiffs.push(`⏳ ยกเลิก: ${stepLabel}`);
                structuredChanges.push({
                    field: `checklist_${k}`,
                    label: `ขั้นตอนย่อย: ${stepLabel}`,
                    old: 'เสร็จสมบูรณ์',
                    new: 'ยังไม่เสร็จ',
                    category: 'STATUS_QC'
                });
            }
        }
    });

    if (checklistDiffs.length > 0) {
        textDiffs.push(`ขั้นตอนย่อย: ${checklistDiffs.join(', ')}`);
    }

    return { textDiffs, structuredChanges };
};

// --- END SMART DIFF ENGINE ---

export const useTasks = (setIsModalOpen?: (isOpen: boolean) => void) => {
    // Consume state and fetchers from Context
    const { 
        tasks, setTasks, 
        fetchTasks, fetchSubTasks, fetchTaskById,
        checkAndExpandRange, fetchAllTasks, 
        isFetching, hasFetchedInitial, fetchCompletedTasks
    } = useTaskContext();
    
    const { showToast } = useToast();
    const { processAction } = useGamification();
    const { currentUserProfile, allUsers } = useUserSession();
    const { showDeleteTaskReason, showAlert } = useGlobalDialog();

    // --- ACTIONS (Write Operations) ---
    // Updated signature to accept Context Data for Diffing
    const handleSaveTask = async (
        task: Task,
        editingTask: Task | null,
        contextData?: SmartDiffContext
    ): Promise<boolean> => {
        const isContent = task.type === 'CONTENT';
        const table = isContent ? 'contents' : 'tasks';
        
        // Check update based on ID existence in current list, or explicit editingTask passed
        let existingTask = editingTask || tasks.find(t => t.id === task.id);
        let isUpdate = !!existingTask;
        const isNewImport = Boolean((task as any)._isNewImport);
        const silentToast = Boolean((task as any)._silentToast);

        // --- 🚀 DB Existence Check for Unscheduled/Filtered Items ---
        if (!isUpdate && task.id && !isNewImport) {
            const dbTask = await fetchTaskById(task.id, task.type);
            if (dbTask) {
                existingTask = dbTask;
                isUpdate = true;
            }
        }

        const patchFields =
            isUpdate && Array.isArray(task._patchFields) && task._patchFields.length > 0
                ? task._patchFields
                : null;

        // --- 🚀 Resiliency for Partial Tasks & Duplicated Tasks ---
        let taskToSave: Task = {
            ...task,
            id: task.id && task.id.trim() ? task.id.trim() : crypto.randomUUID(),
        };
        const sourceTaskId = (task as any)._sourceTaskId;
        if (sourceTaskId) {
            const fullSourceTask = await fetchTaskById(sourceTaskId, task.type);
            if (fullSourceTask) {
                taskToSave = {
                    ...fullSourceTask,
                    id: taskToSave.id,
                    title: task.title,
                    startDate: task.startDate,
                    endDate: task.endDate,
                    assigneeIds: task.assigneeIds && task.assigneeIds.length > 0
                        ? task.assigneeIds
                        : fullSourceTask.assigneeIds,
                    isUnscheduled: task.isUnscheduled ?? false,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    sponsorship: fullSourceTask.sponsorship
                        ? {
                            ...fullSourceTask.sponsorship,
                            taskId: taskToSave.id,
                        }
                        : undefined,
                    _isPartial: false,
                } as any;
            }
        } else if (isUpdate && !patchFields && task._isPartial) {
            const fullTask = await fetchTaskById(task.id, task.type);
            if (!fullTask) {
                showToast(
                    'ไม่สามารถโหลดข้อมูลเต็มของรายการได้ จึงยกเลิกการบันทึกเพื่อป้องกันข้อมูลเดิมหาย กรุณาลองใหม่',
                    'error'
                );
                return false;
            }
            existingTask = fullTask;
            taskToSave = mergePartialTaskOntoFull(fullTask, task);
        }

        const nowStr = format(new Date(), 'yyyy-MM-dd');
        const effectiveEndDate = taskToSave.endDate
            ? (taskToSave.endDate instanceof Date ? taskToSave.endDate : new Date(taskToSave.endDate))
            : new Date();
        const isCurrentlyOverdue =
            !taskToSave.isUnscheduled && format(effectiveEndDate, 'yyyy-MM-dd') < nowStr;

        let dbPayload: Record<string, unknown>;

        if (patchFields) {
            const scopedPayload = buildScopedUpdatePayload(taskToSave, patchFields, isContent);
            const touchesSchedule =
                patchFields.includes('endDate') || patchFields.includes('isUnscheduled');
            dbPayload = {
                ...scopedPayload,
                ...(touchesSchedule && existingTask?.is_penalized && !isCurrentlyOverdue
                    ? {
                          is_penalized: false,
                          last_penalized_at: null,
                      }
                    : {}),
            };
        } else {
            const basePayload = {
                title: taskToSave.title,
                description: taskToSave.description,
                status: taskToSave.status,
                tags: taskToSave.tags,
                start_date: taskToSave.startDate.toISOString(),
                end_date: taskToSave.endDate.toISOString(),
                assignee_ids: (taskToSave.assigneeIds || []).filter(Boolean),
                scheduled_time: taskToSave.scheduledTime,
                assets: taskToSave.assets || [], 
                ...(isContent ? {} : { 
                    priority: taskToSave.priority,
                    type: taskToSave.type || 'TASK', 
                    target_position: taskToSave.targetPosition,
                    difficulty: taskToSave.difficulty || 'MEDIUM',
                    estimated_hours: taskToSave.estimatedHours || 0,
                    assignee_type: taskToSave.assigneeType,
                    caution: taskToSave.caution,
                    importance: taskToSave.importance,
                    content_id: taskToSave.contentId || null,
                    roadmap_id: taskToSave.roadmapId || null,
                    ...(taskToSave.projectId !== undefined ? { project_id: taskToSave.projectId || null } : {}),
                    ...(taskToSave.phaseId !== undefined ? { phase_id: taskToSave.phaseId || null } : {}),
                    ...(taskToSave.dependsOnTaskId !== undefined
                        ? { depends_on_task_id: taskToSave.dependsOnTaskId || null }
                        : {}),
                    ...(taskToSave.isMilestone !== undefined ? { is_milestone: Boolean(taskToSave.isMilestone) } : {}),
                    ...(taskToSave.workstream !== undefined ? { workstream: taskToSave.workstream || 'GENERAL' } : {}),
                    ...(taskToSave.checklistItems !== undefined
                        ? { checklist_items: taskToSave.checklistItems || [] }
                        : {}),
                    show_on_board: taskToSave.showOnBoard || false,
                    script_id: taskToSave.scriptId || null 
                }) 
            };

            const contentPayload = isContent ? {
                pillar: taskToSave.pillar,
                content_formats: taskToSave.contentFormats || [],
                category: taskToSave.category || null,
                remark: taskToSave.remark || null,
                channel_id: taskToSave.channelId || null,
                target_platform: taskToSave.targetPlatforms || null,
                is_unscheduled: taskToSave.isUnscheduled || false,
                idea_owner_ids: taskToSave.ideaOwnerIds || [],
                editor_ids: taskToSave.editorIds || [],
                published_links: taskToSave.publishedLinks || null,
                shoot_date: taskToSave.shootDate ? taskToSave.shootDate.toISOString() : null,
                shoot_location: taskToSave.shootLocation || null,
                shoot_trip_id: taskToSave.shootTripId || null,
                shoot_time_start: taskToSave.shootTimeStart || null,
                shoot_time_end: taskToSave.shootTimeEnd || null,
                shoot_notes: taskToSave.shootNotes || null,
                is_in_shoot_queue: taskToSave.isInShootQueue || false,
                local_path: taskToSave.localPath !== undefined ? (taskToSave.localPath || null) : (existingTask?.localPath || null),
                drive_label: taskToSave.driveLabel !== undefined ? (taskToSave.driveLabel || null) : (existingTask?.driveLabel || null),
                storage_hub_id: taskToSave.storageHubId !== undefined ? (taskToSave.storageHubId || null) : (existingTask?.storageHubId || null),
                scheduled_time: taskToSave.scheduledTime,
                sub_checklist_progress: taskToSave.subChecklistProgress || {},
                ...(taskToSave.projectId !== undefined ? { project_id: taskToSave.projectId || null } : {}),
                ...(taskToSave.phaseId !== undefined ? { phase_id: taskToSave.phaseId || null } : {}),
                ...(taskToSave.workstream !== undefined ? { workstream: taskToSave.workstream || 'CONTENT_ADS' } : {}),
            } : {};

            dbPayload = { 
                ...basePayload, 
                ...contentPayload,
                // Reset penalization if it's no longer overdue
                ...(isUpdate && existingTask?.is_penalized && !isCurrentlyOverdue ? {
                    is_penalized: false,
                    last_penalized_at: null
                } : {})
            };
        }

        // Build clean task representation for optimistic state & diffing
        const cleanTaskForState: Task = { ...taskToSave };
        delete cleanTaskForState._patchFields;

        // --- Optimistic Update ---
        if (isUpdate) {
            if (Object.keys(dbPayload).length === 0) {
                return true;
            }

            const previousTasks = [...tasks];
            
            // Update Context State Immediately (preserving already-hydrated detail fields on partial/scoped updates)
            setTasks(prev => {
                const existsInPrev = prev.some(t => t.id === task.id);
                if (existsInPrev) {
                    if (task.contentId && task.showOnBoard === false) {
                        return prev.filter(t => t.id !== task.id);
                    }
                    return prev.map(t => {
                        if (t.id !== task.id) return t;
                        if (patchFields) {
                            const patched: Record<string, unknown> = { ...t };
                            for (const field of patchFields) {
                                patched[field] = cleanTaskForState[field];
                            }
                            return patched as unknown as Task;
                        }
                        return mergeTaskStatePreservingDetails(t, cleanTaskForState);
                    });
                } else {
                    if (task.type === 'CONTENT' || (task.contentId && task.showOnBoard === true)) {
                        return [...prev, cleanTaskForState];
                    }
                    return prev;
                }
            });
            
            if (!task.contentId && setIsModalOpen) {
                setIsModalOpen(false); 
            }

            try {
                const candidateOptionalCols = isContent
                    ? OPTIONAL_CONTENT_PROJECT_COLUMNS
                    : OPTIONAL_TASK_PROJECT_COLUMNS;
                const currentUpdatePayload: Record<string, unknown> = { ...dbPayload };

                let { data: updatedRows, error } = await (supabase.from(table) as any)
                    .update(currentUpdatePayload)
                    .eq('id', task.id)
                    .select('id');

                for (let attempt = 0; attempt < candidateOptionalCols.length && error; attempt += 1) {
                    const activeOptional = new Set(
                        candidateOptionalCols.filter((c) => c in currentUpdatePayload)
                    );
                    if (activeOptional.size === 0) break;

                    const matchedMissing = detectMissingColumnsFromError(
                        error,
                        candidateOptionalCols,
                        activeOptional
                    );
                    const msgLower = (error.message || '').toLowerCase();
                    const isGenericColErr =
                        error.code === '42703' ||
                        error.code === 'PGRST204' ||
                        msgLower.includes('does not exist') ||
                        msgLower.includes('schema cache');

                    if (!isGenericColErr && matchedMissing.length === 0) break;

                    const colsToStrip =
                        matchedMissing.length > 0
                            ? matchedMissing
                            : [candidateOptionalCols.find((c) => activeOptional.has(c))].filter(
                                  (v): v is (typeof candidateOptionalCols)[number] => Boolean(v)
                              );
                    if (colsToStrip.length === 0) break;

                    if (colsToStrip.includes('project_id') && taskToSave.projectId) {
                        throw new Error(
                            `ฐานข้อมูลยังไม่มีคอลัมน์ project_id บนตาราง ${table} กรุณารัน SQL Migration (20261213000000 / 20261213030000) ก่อนบันทึกงานโปรเจกต์`
                        );
                    }

                    colsToStrip.forEach((col) => {
                        delete currentUpdatePayload[col];
                    });

                    const retry = await (supabase.from(table) as any)
                        .update(currentUpdatePayload)
                        .eq('id', task.id)
                        .select('id');
                    updatedRows = retry.data;
                    error = retry.error;
                }

                if (error) throw error;
                if (!updatedRows || updatedRows.length === 0) {
                    throw new Error('ไม่มีสิทธิ์แก้ไขรายการนี้ หรือพื้นที่ทำงานไม่ตรงกัน กรุณารีเฟรชหน้าจอแล้วลองใหม่');
                }
                
                const { data: { user } } = await supabase.auth.getUser();

                // --- NOTIFICATION: NEW ASSIGNMENT (ON UPDATE — all roles, skip self) ---
                if (existingTask) {
                    try {
                        await dispatchTaskAssignmentNotifications({
                            task: taskToSave,
                            previousTask: existingTask,
                            actorUserId: user?.id || null,
                            sourceLabel: 'TASK_MODAL_UPDATE',
                        });
                    } catch (notifErr) {
                        console.warn('[useTasks] Assignment update notification warning:', notifErr);
                    }
                }

                // --- SMART AUDIT LOGGING (V10) ---
                if (user && existingTask) {
                    const diffTarget: Task = patchFields
                        ? (() => {
                              const next: Record<string, unknown> = { ...existingTask };
                              for (const field of patchFields) {
                                  next[field] = cleanTaskForState[field];
                              }
                              return next as unknown as Task;
                          })()
                        : cleanTaskForState;
                    const { textDiffs, structuredChanges } = generateSmartDiff(existingTask, diffTarget, contextData);
                    
                    if (textDiffs.length > 0) {
                        await supabase.from('task_logs').insert({
                            task_id: isContent ? null : task.id,
                            content_id: isContent ? task.id : null,
                            user_id: user.id,
                            action: 'UPDATED',
                            details: `แก้ไข: ${textDiffs.join(', ')}`,
                            metadata: {
                                changes: structuredChanges,
                                source: patchFields ? 'QUICK_PATCH' : 'TASK_MODAL'
                            }
                        });
                    }
                }

                // --- 🚀 NEW: Sponsorship Detail Save (Skip during scoped quick-patches) ---
                if (!patchFields && isContent && task.sponsorship !== undefined) {
                    if (task.sponsorship && task.sponsorship.isSponsored) {
                        await sponsorshipService.saveSponsorshipDetail(task.id, task.sponsorship);
                    } else {
                        // If it was sponsored but now unticked, delete from database
                        await sponsorshipService.deleteSponsorshipDetail(task.id);
                    }
                }
                
                if (!silentToast) {
                    showToast('แก้ไขข้อมูลสำเร็จ (Synced)', 'success');
                }
                
                // Gamification
                const isCompleted = isTaskCompleted(task.status as string);
                const wasCompleted = existingTask && isTaskCompleted(existingTask.status as string);
                if (isCompleted && !wasCompleted) {
                    const peopleToReward = new Set([
                        ...(task.assigneeIds || []),
                        ...(task.ideaOwnerIds || []),
                        ...(task.editorIds || [])
                    ]);
                    peopleToReward.forEach(uid => processAction(uid, 'TASK_COMPLETE', { ...task, id: task.id }));
                }

            } catch (dbError: any) {
                console.error(dbError);
                setTasks(previousTasks); // Rollback
                showToast('บันทึกไม่สำเร็จ: ' + dbError.message, 'error');
                return false;
            }
            return true;
        }
        else {
            // Create New
            try {
                const candidateOptionalCols = isContent
                    ? OPTIONAL_CONTENT_PROJECT_COLUMNS
                    : OPTIONAL_TASK_PROJECT_COLUMNS;
                const currentInsertPayload: Record<string, unknown> = {
                    id: taskToSave.id,
                    org_id: getActiveOrgIdSync(),
                    ...dbPayload,
                };
                let { error } = await (supabase.from(table) as any).insert(currentInsertPayload);

                for (let attempt = 0; attempt < candidateOptionalCols.length && error; attempt += 1) {
                    const activeOptional = new Set(
                        candidateOptionalCols.filter((c) => c in currentInsertPayload)
                    );
                    if (activeOptional.size === 0) break;

                    const matchedMissing = detectMissingColumnsFromError(
                        error,
                        candidateOptionalCols,
                        activeOptional
                    );
                    const msgLower = (error.message || '').toLowerCase();
                    const isGenericColErr =
                        error.code === '42703' ||
                        error.code === 'PGRST204' ||
                        msgLower.includes('does not exist') ||
                        msgLower.includes('schema cache');

                    if (!isGenericColErr && matchedMissing.length === 0) break;

                    const colsToStrip =
                        matchedMissing.length > 0
                            ? matchedMissing
                            : [candidateOptionalCols.find((c) => activeOptional.has(c))].filter(
                                  (v): v is (typeof candidateOptionalCols)[number] => Boolean(v)
                              );
                    if (colsToStrip.length === 0) break;

                    if (colsToStrip.includes('project_id') && taskToSave.projectId) {
                        throw new Error(
                            `ฐานข้อมูลยังไม่มีคอลัมน์ project_id บนตาราง ${table} กรุณารัน SQL Migration (20261213000000 / 20261213030000) ก่อนบันทึกงานโปรเจกต์`
                        );
                    }

                    colsToStrip.forEach((col) => {
                        delete currentInsertPayload[col];
                    });

                    const retry = await (supabase.from(table) as any).insert(currentInsertPayload);
                    error = retry.error;
                }

                if (error) throw error;
                
                const { data: { user } } = await supabase.auth.getUser();

                // --- NOTIFICATION: NEW ASSIGNMENT (ON CREATE — all roles, skip self) ---
                try {
                    await dispatchTaskAssignmentNotifications({
                        task: taskToSave,
                        actorUserId: user?.id || null,
                        sourceLabel: sourceTaskId ? 'TASK_MODAL_DUPLICATE' : 'TASK_MODAL_CREATE',
                    });
                } catch (notifErr) {
                    console.warn('[useTasks] Assignment create notification warning:', notifErr);
                }

                // Update Context State (if suitable for list)
                if (!taskToSave.contentId || taskToSave.showOnBoard) {
                    setTasks(prev => [...prev, taskToSave]);
                    if (!sourceTaskId && setIsModalOpen) setIsModalOpen(false);
                }

                // Log Creation (Always log creations)
                const logPayload: any = {
                     action: 'CREATED',
                     details: sourceTaskId ? `คัดลอกงานใหม่: ${taskToSave.title}` : `สร้างใหม่: ${taskToSave.title}`,
                     user_id: user?.id
                };
                if (isContent) logPayload.content_id = taskToSave.id;
                else logPayload.task_id = taskToSave.id;
                await supabase.from('task_logs').insert(logPayload);

                // --- 🚀 NEW: Sponsorship Detail Save ---
                if (isContent && taskToSave.sponsorship && taskToSave.sponsorship.isSponsored) {
                    await sponsorshipService.saveSponsorshipDetail(taskToSave.id, taskToSave.sponsorship);
                }

                if (!silentToast) {
                    showToast('สร้างใหม่สำเร็จ', 'success');
                }
                return true;

            } catch (dbError: any) {
                 console.error(dbError);
                 showToast('สร้างไม่สำเร็จ: ' + dbError.message, 'error');
                 return false;
            }
        }
    };

    const handleDelayTask = async (taskId: string, newDate: Date, reason: string, userId: string) => {
        const previousTasks = [...tasks];
        
        // Optimistic
        setTasks(prev => prev.map(t => t.id === taskId ? { 
            ...t, 
            startDate: newDate, 
            endDate: newDate 
        } : t));

        try {
            const targetTask = tasks.find(t => t.id === taskId);
            if (!targetTask) return;
            const table = targetTask.type === 'CONTENT' ? 'contents' : 'tasks';

            const { error: taskError } = await supabase
                .from(table)
                .update({ 
                    end_date: newDate.toISOString(), 
                    start_date: newDate.toISOString()
                })
                .eq('id', taskId);
            
            if (taskError) throw taskError;

            // Delayed tasks are significant, always log
            const logPayload: any = {
                user_id: userId,
                action: 'DELAYED',
                details: `เลื่อนกำหนดส่งเป็น ${format(newDate, 'dd/MM/yyyy')}`,
                reason: reason
            };
            if (targetTask.type === 'CONTENT') logPayload.content_id = taskId;
            else logPayload.task_id = taskId;

            await supabase.from('task_logs').insert(logPayload);
            showToast('บันทึกการเลื่อนงานแล้ว ⏳', 'warning');

        } catch (err: any) {
            setTasks(previousTasks); // Rollback
            showToast('เกิดข้อผิดพลาด: ' + err.message, 'error');
        }
    };

    const handleDeleteTask = async (
        taskId: string,
        taskType?: 'CONTENT' | 'TASK',
        options?: { reason?: string; taskSnapshot?: Task }
    ): Promise<boolean> => {
        const previousTasks = [...tasks];
        let targetTask: Task | null | undefined =
            options?.taskSnapshot || previousTasks.find(t => t.id === taskId);

        if (!targetTask) {
            try {
                targetTask = await fetchTaskById(taskId, taskType);
            } catch {
                targetTask = undefined;
            }
        }

        const resolvedType: 'CONTENT' | 'TASK' =
            taskType || (targetTask?.type === 'CONTENT' ? 'CONTENT' : 'TASK');

        // 1. Execution-level Permission Guard (Admin or Assignee/Idea Owner/Editor only)
        if (currentUserProfile && targetTask && !canDeleteTask(targetTask, currentUserProfile)) {
            await showAlert(
                'เฉพาะผู้รับผิดชอบงานนี้หรือหัวหน้า (Admin) เท่านั้นที่สามารถลบงานได้',
                '🔒 ไม่มีสิทธิ์ลบงาน'
            );
            return false;
        }

        // 2. Mandatory Deletion Reason Modal (prevents bypassing from any UI surface)
        let finalReason = options?.reason?.trim() || '';
        if (finalReason.length < 3) {
            const enteredReason = await showDeleteTaskReason({
                taskTitle: targetTask?.title || 'งานนี้',
                taskType: resolvedType,
                endDate: targetTask?.endDate || null,
            });
            if (!enteredReason || enteredReason.trim().length < 3) {
                return false;
            }
            finalReason = enteredReason.trim();
        }

        // 3. Optimistic removal & DB Delete
        setTasks(prev => prev.filter(t => t.id !== taskId));
        if (setIsModalOpen) setIsModalOpen(false);

        try {
            const table = resolvedType === 'CONTENT' ? 'contents' : 'tasks';
            const { error } = await supabase.from(table).delete().eq('id', taskId);
            if (error) throw error;

            // 4. Multi-Channel Admin Alert (In-App Snapshot + Web Push + Private LINE DM)
            let notifiedAdmins = 0;
            try {
                notifiedAdmins = await dispatchTaskDeletedAdminAlert({
                    taskId,
                    resolvedType,
                    taskSnapshot: targetTask,
                    reason: finalReason,
                    actor: currentUserProfile,
                    allUsers,
                });
            } catch (notifErr) {
                console.error('Failed to dispatch task deletion alert:', notifErr);
            }

            showToast(
                notifiedAdmins > 0
                    ? 'ลบงานและแจ้งเตือนหัวหน้าเรียบร้อยแล้ว 🗑️'
                    : 'ลบงานเรียบร้อยแล้ว 🗑️',
                'info'
            );
            return true;
        } catch (dbError) {
            setTasks(previousTasks); // Rollback
            showToast('ลบไม่สำเร็จ (กู้คืนข้อมูล)', 'error');
            return false;
        }
    };

    const handleSendToQC = async (task: Task, currentUser: User, submissionNotes?: string, submissionAssetUrl?: string, reviewerId?: string) => {
        // 0. Fetch latest state from DB to ensure round consistency and prevent double submission
        // This is critical for resiliency against stale frontend state
        const { data: dbReviews, error: fetchError } = await supabase
            .from('task_reviews')
            .select('round, status')
            .eq('task_id', task.id)
            .order('round', { ascending: false });

        if (fetchError) throw fetchError;

        // 0.1 Check for existing pending review in DB
        const hasPending = dbReviews?.some(r => r.status === 'PENDING');
        if (hasPending) {
             const pendingRound = dbReviews?.find(r => r.status === 'PENDING')?.round;
             throw new Error(`ตวรจพบรายการ "Draft ${pendingRound}" ที่รอการตรวจสอบอยู่แล้วในระบบ กรุณารอการตรวจสอบรอบนี้ให้เสร็จสิ้นก่อนครับ`);
        }

        // 0.2 Calculate correct next round from DB
        const maxRoundInDB = dbReviews && dbReviews.length > 0 ? dbReviews[0].round : 0;
        const nextRound = maxRoundInDB + 1;

        // 1. Insert Review Record
        const { error: reviewError } = await supabase.from('task_reviews').insert({
            task_id: task.id,
            content_id: null,
            round: nextRound,
            scheduled_at: new Date().toISOString(),
            status: 'PENDING',
            reviewer_id: reviewerId || null,
            submission_notes: submissionNotes || null,
            submission_asset_url: submissionAssetUrl || null
        });

        if (reviewError) {
            // Handle unique constraint failure specifically if it still happens despite our check
            if (reviewError.code === '23505') {
                throw new Error('เกิดการส่งงานซ้ำซ้อนในเวลาเดียวกัน (Round Conflict) กรุณารีเฟรชและลองใหม่อีกครั้ง');
            }
            throw reviewError;
        }
        emitRevisionUpdatedEvent({ taskId: task.id });

        // 2. Log Action
        await supabase.from('task_logs').insert({
            task_id: task.id,
            user_id: currentUser.id,
            action: 'SENT_TO_QC',
            details: `ส่งงาน (Submission ${nextRound})`
        });

        // 3. Update Task Status to WAITING and show on board
        const targetStatus = 'WAITING';
        const { error: updateError } = await supabase
            .from('tasks')
            .update({ 
                status: targetStatus,
                show_on_board: true 
            })
            .eq('id', task.id);

        if (updateError) throw updateError;

        // 4. Send Notifications to designated reviewer or Organization Admins
        try {
            let targetUserIds: string[] = [];
            if (reviewerId) {
                targetUserIds = [reviewerId];
            } else {
                targetUserIds = await fetchOrgAdminIds(currentUser.id);
            }

            if (targetUserIds.length > 0) {
                const notifications = targetUserIds.map(userId => ({
                    user_id: userId,
                    type: 'QC_REQUEST',
                    title: `🚀 งานรอตรวจ: ${task.title}`,
                    message: `${currentUser.name} ส่งงานให้ตรวจสอบ (รอบที่ ${nextRound})`,
                    related_id: task.id,
                    link_path: 'QUALITY_GATE',
                    is_read: false
                }));
                await insertAndDispatchNotifications(notifications, {
                    category: 'QC_REQUEST',
                    senderId: currentUser.id
                });
            }

            // Notify group teammates (excluding submitter and already-notified reviewers/admins)
            const reviewerNotifiedSet = new Set(targetUserIds);
            const teammateIds = Array.from(
                new Set(
                    (task.assigneeIds || []).filter(
                        uid => uid && uid !== currentUser.id && !reviewerNotifiedSet.has(uid)
                    )
                )
            );
            if (teammateIds.length > 0) {
                const teamNotifications = teammateIds.map(uid => ({
                    user_id: uid,
                    type: 'REVIEW',
                    title: `📤 เพื่อนร่วมทีมส่งตรวจงานแล้ว: ${task.title}`,
                    message: `${currentUser.name} ส่งตรวจงานนี้แล้ว (รอบที่ ${nextRound}) · สถานะเปลี่ยนเป็นรอตรวจ`,
                    related_id: task.id,
                    link_path: 'DASHBOARD',
                    metadata: { taskId: task.id, round: nextRound, submittedBy: currentUser.id },
                    is_read: false
                }));
                await insertAndDispatchNotifications(teamNotifications, {
                    category: 'REVIEW',
                    senderId: currentUser.id
                });
            }
        } catch (notifError) {
            console.error("Failed to send QC notifications:", notifError);
            // Non-blocking error
        }

        // 5. Return updated task for optimistic UI
        const newOptimisticReview = {
            id: `temp-${Date.now()}`,
            taskId: task.id,
            round: nextRound,
            scheduledAt: new Date(),
            status: 'PENDING',
            reviewerId: reviewerId || null
        };

        const updatedTask: Task = { 
            ...task, 
            status: targetStatus,
            showOnBoard: true,
            reviews: [...(task.reviews || []), newOptimisticReview as any]
        };

        // Update global state if it's in the list
        setTasks(prev => prev.map(t => t.id === task.id ? updatedTask : t));

        return updatedTask;
    };

    return {
        tasks,
        fetchTasks,
        fetchSubTasks,
        fetchTaskById,
        handleSaveTask,
        handleDeleteTask,
        handleDelayTask,
        handleSendToQC,
        checkAndExpandRange,
        fetchAllTasks,
        isFetching,
        hasFetchedInitial,
        fetchCompletedTasks
    };
};
