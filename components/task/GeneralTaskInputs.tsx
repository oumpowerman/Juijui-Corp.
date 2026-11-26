
import React, { useState, useEffect, useRef } from 'react';
import { Task, User, MasterOption, ScriptSummary, Channel, DeadlineRequest, ReviewSession } from '../../types';
import { useGeneralTaskForm } from '../../hooks/useGeneralTaskForm';
import { AlertTriangle, Trash2, Send, Loader2, Lock, Eye, CheckCircle, XCircle, Calendar as CalendarIcon, Tag, Pencil } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../context/ToastContext';
import { useGlobalDialog } from '../../context/GlobalDialogContext';
import { useNotificationContext } from '../../context/NotificationContext';
import { useTaskContext } from '../../context/TaskContext';
import TaskAssets from '../TaskAssets'; 
import { isTaskCompleted } from '../../constants';
import { format } from 'date-fns';
import { useScripts } from '../../hooks/useScripts'; 
import { useDeadlineRequests } from '../../hooks/useDeadlineRequests';
import { useTasks } from '../../hooks/useTasks';
import { toLocalYMD } from '../../utils/dateUtils';
import { formatDisplayDate } from '../ui/DatePickerModal';
import CollapsibleTagInput, { CollapsibleTagInputRef } from '../shared/CollapsibleTagInput';
import { canDeleteTask } from '../../utils/taskPermissions';

// Import Form Parts
import GTAssigneeSelector from './form-parts/GTAssigneeSelector';
import GTHeaderInput from './form-parts/GTHeaderInput';
import GTProjectLinker from './form-parts/GTProjectLinker';
import GTCoreDetails from './form-parts/GTCoreDetails';
import GTGuidelines from './form-parts/GTGuidelines';
import GTGamification from './form-parts/GTGamification';
import GTDateScheduler from './form-parts/GTDateScheduler';
import GTScriptLinker from './form-parts/GTScriptLinker'; 
import CreateScriptModal from '../script/hub/CreateScriptModal';
import ContentActionFooter from './content-parts/ContentActionFooter';
import DeadlineExtensionModal from './form-parts/DeadlineExtensionModal';
import QCSubmissionModal from './QCSubmissionModal';

interface GeneralTaskInputsProps {
    initialData?: Task | null;
    selectedDate?: Date | null;
    users: User[];
    masterOptions: MasterOption[];
    currentUser?: User; 
    onSave: (task: Task) => void;
    onDelete?: (taskId: string) => Promise<boolean | void> | boolean | void;
    onClose: () => void;
    projects?: Task[]; 
    channels?: Channel[]; // Add optional channels prop
    // New Props for Script Editor interaction
    onEditScript: (scriptId: string) => void;
    onOpenTask?: (task: Task) => void;
}

const GeneralTaskInputs: React.FC<GeneralTaskInputsProps> = ({ 
    initialData, selectedDate, users, masterOptions, currentUser, onSave, onDelete, onClose, projects = [], channels = [], onEditScript, onOpenTask
}) => {
    const { showToast } = useToast();
    const { showConfirm, showAlert, showPrompt } = useGlobalDialog();
    const [isSendingQC, setIsSendingQC] = useState(false);
    const [qcSenderName, setQcSenderName] = useState<string>('');
    const isAdmin = currentUser?.role === 'ADMIN';
    const isCreative = currentUser?.position === 'Creative' || isAdmin;

    const tagInputRef = useRef<CollapsibleTagInputRef>(null);

    const {
        title, setTitle,
        description, setDescription,
        status, setStatus,
        priority, setPriority,
        startDate, setStartDate,
        endDate, setEndDate,
        scheduledTime, setScheduledTime,
        assigneeType, setAssigneeType,
        assigneeIds, setAssigneeIds,
        targetPosition, setTargetPosition,
        caution, setCaution,
        importance, setImportance,
        difficulty, setDifficulty,
        estimatedHours, setEstimatedHours,
        contentId, handleSetParentProject,
        showOnBoard, setShowOnBoard,
        scriptId, setScriptId, 
        assets, addAsset, removeAsset, updateAsset,
        tags, setTags,
        error,
        isSaving,
        taskStatusOptions,
        handleSubmit,
        toggleUserSelection
    } = useGeneralTaskForm({
        initialData,
        selectedDate,
        users,
        masterOptions,
        onSave,
        projects,
        currentUser,
        tagInputRef
    });

    const { handleSendToQC: sendToQC } = useTasks();
    
    // --- Script Linking Logic (Local to Form) ---
    const { 
        getScriptById, 
        createScript 
    } = useScripts(currentUser || { id: '', name: '', role: 'MEMBER' } as User);

    const [linkedScript, setLinkedScript] = useState<ScriptSummary | null>(null);
    const [isLoadingScript, setIsLoadingScript] = useState(false);
    const [isCreateScriptModalOpen, setIsCreateScriptModalOpen] = useState(false);

    // Fetch Linked Script Summary (to show in the Linker Card)
    useEffect(() => {
        const fetchLinked = async () => {
            if (scriptId) {
                setIsLoadingScript(true);
                const script = await getScriptById(scriptId);
                if (script) setLinkedScript(script);
                setIsLoadingScript(false);
            } else {
                setLinkedScript(null);
            }
        };
        fetchLinked();
    }, [scriptId]);

    // Handle Create Script
    const handleCreateScriptSubmit = async (data: any) => {
        const newScriptId = await createScript({
            ...data,
        });
        if (newScriptId) {
            setScriptId(newScriptId);
            setIsCreateScriptModalOpen(false);
            // CHANGED: Removed auto-open. Just notify and link.
            showToast('สร้างสคริปต์เรียบร้อย! (Linked)', 'success');
        }
    };
    
    // --- Deadline Extension Logic ---
    const [isExtensionModalOpen, setIsExtensionModalOpen] = useState(false);
    const [pendingExtension, setPendingExtension] = useState<DeadlineRequest | null>(null);
    const {
        getPendingRequestForTask,
        createRequest,
        updateRequest,
        cancelRequest,
        resolveRequest,
        isLoading: isProcessingExtension
    } = useDeadlineRequests(currentUser);
    const { refreshData: refreshNotifications } = useNotificationContext();
    const { fetchTasks } = useTaskContext();
    
    // --- QC Submission Modal State & Handlers ---
    const [isQCModalOpen, setIsQCModalOpen] = useState(false);
    const [taskForQC, setTaskForQC] = useState<Task | null>(initialData || null);

    useEffect(() => {
        if (initialData) {
            setTaskForQC(initialData);
        }
    }, [initialData]);

    const handleConfirmQCSubmit = async (notes: string, reviewerId: string) => {
        try {
            const targetTask = taskForQC || initialData!;
            const submissionAssetUrl = assets.length > 0 ? assets[assets.length - 1].url : undefined;
            const updatedTask = await sendToQC(targetTask, currentUser!, notes || undefined, submissionAssetUrl, reviewerId);
            
            setStatus(updatedTask.status);
            onSave(updatedTask);
            
            await showAlert('ส่งงานเรียบร้อยแล้ว! 🚀 ผู้ตรวจที่คุณเลือกจะได้รับแจ้งเตือนทันทีและงานจะย้ายไปที่ช่อง "รอตรวจ"', 'ส่งงานสำเร็จ');
            onClose();
        } catch (err: any) {
            console.error("Submission error details:", err);
            showToast(err.message || 'ส่งงานไม่สำเร็จ', 'error');
            throw err;
        }
    };

    useEffect(() => {
        const fetchPendingExtension = async () => {
            if (!initialData?.id) return;
            const request = await getPendingRequestForTask(initialData.id);
            setPendingExtension(request);
        };
        fetchPendingExtension();
    }, [initialData?.id, getPendingRequestForTask]);

    const handleRequestExtension = async (newDateStr: string, reason: string, approverId?: string) => {
        if (!initialData?.id) return;
        if (pendingExtension) {
            showToast('งานนี้มีคำขอเลื่อนที่รออนุมัติอยู่แล้ว', 'info');
            return;
        }

        const { success, data, error } = await createRequest(initialData.id, newDateStr, reason, approverId);

        if (success && data) {
            showToast('ส่งคำขอเลื่อนกำหนดส่งแล้ว รอ Admin พิจารณา', 'success');
            setIsExtensionModalOpen(false);
            setPendingExtension(data);
            refreshNotifications().catch(() => {});
        } else {
            showToast('เกิดข้อผิดพลาดในการส่งคำขอ: ' + error, 'error');
        }
    };

    const handleUpdateExtension = async (requestId: string, newDateStr: string, reason: string, approverId?: string) => {
        if (!initialData?.id) return;
        const canEditRequest = isAdmin || (currentUser && (initialData.assigneeIds || []).includes(currentUser.id));
        if (!canEditRequest) {
            showToast('เฉพาะผู้รับผิดชอบงานในกลุ่มหรือ Admin เท่านั้นที่แก้ไขคำขอได้', 'error');
            return;
        }
        const { success, data, error } = await updateRequest(requestId, initialData.id, newDateStr, reason, approverId);

        if (success && data) {
            showToast('อัปเดตคำขอเลื่อนกำหนดส่งแล้ว', 'success');
            setIsExtensionModalOpen(false);
            setPendingExtension(data);
            refreshNotifications().catch(() => {});
        } else {
            showToast('ไม่สามารถแก้ไขคำขอได้: ' + error, 'error');
        }
    };

    const handleCancelExtension = async (requestId: string) => {
        if (!initialData?.id) return;
        const canCancelRequest = isAdmin || (currentUser && (initialData.assigneeIds || []).includes(currentUser.id));
        if (!canCancelRequest) {
            showToast('เฉพาะผู้รับผิดชอบงานในกลุ่มหรือ Admin เท่านั้นที่ยกเลิกคำขอได้', 'error');
            return;
        }
        const confirmed = await showConfirm('ต้องการยกเลิกคำขอเลื่อนกำหนดส่งนี้หรือไม่?', 'ยืนยันการยกเลิกคำขอ', true);
        if (!confirmed) return;

        const { success, error } = await cancelRequest(requestId, initialData.id);
        if (success) {
            showToast('ยกเลิกคำขอเลื่อนกำหนดส่งแล้ว', 'info');
            setPendingExtension(null);
            setIsExtensionModalOpen(false);
            refreshNotifications().catch(() => {});
        } else {
            showToast('ไม่สามารถยกเลิกคำขอได้: ' + error, 'error');
        }
    };

    const handleResolveExtension = async (requestId: string, isApproved: boolean, newDate?: Date) => {
        if (!initialData?.id || isProcessingExtension) return;

        let feedback: string | undefined;
        if (!isApproved) {
            const reasonInput = await showPrompt('ระบุเหตุผลที่ไม่อนุมัติ (ไม่บังคับ)', '', 'ปฏิเสธคำขอเลื่อนกำหนดส่ง');
            if (reasonInput === null) return;
            feedback = reasonInput.trim() || undefined;
        }

        // Optimistic Update: Remove pending banner and update end date
        const previousExtension = pendingExtension;
        const previousEndDate = endDate;

        setPendingExtension(null);
        if (isApproved && newDate) {
            setEndDate(toLocalYMD(newDate));
        }

        const { success, error } = await resolveRequest(requestId, initialData.id, isApproved, newDate, 'TASK', feedback);

        if (success) {
            showToast(isApproved ? 'อนุมัติการเลื่อนกำหนดส่งแล้ว' : 'ปฏิเสธคำขอแล้ว', isApproved ? 'success' : 'warning');
            Promise.all([fetchTasks(), refreshNotifications()]).catch((err) =>
                console.error('Error syncing task/notifications after resolve:', err)
            );
        } else {
            setPendingExtension(previousExtension);
            setEndDate(previousEndDate);
            showToast('เกิดข้อผิดพลาด: ' + error, 'error');
        }
    };

    // --- Standard Task Logic ---

    useEffect(() => {
        const fetchSender = async () => {
            if (status === 'WAITING' && initialData?.id) {
                const { data } = await supabase
                    .from('task_logs')
                    .select('user_id, profiles(full_name)')
                    .eq('task_id', initialData.id)
                    .eq('action', 'SENT_TO_QC')
                    .order('created_at', { ascending: false })
                    .limit(1)
                    .single();
                
                if (data && (data as any).profiles) {
                    setQcSenderName((data as any).profiles.full_name);
                }
            }
        };
        fetchSender();
    }, [status, initialData?.id]);

    const activeUsers = users.filter(u => u.isActive);
    
    // Fix: Permission should be based on INITIAL data to prevent self-unlocking
    const initialAssignees = initialData?.assigneeIds || [];
    const isOwnerOrAssignee = (currentUser && initialAssignees.includes(currentUser.id)) || isAdmin;
    
    const isWaiting = status === 'WAITING';
    const isReadOnly = (!!initialData && !isOwnerOrAssignee) || (isWaiting && !isAdmin);

    const filteredStatusOptions = React.useMemo(() => {
        if (isAdmin) return taskStatusOptions;
        // Member only Todo and Doing as requested
        return taskStatusOptions.filter(opt => opt.key === 'TODO' || opt.key === 'DOING');
    }, [taskStatusOptions, isAdmin]);

    const suggestedTasks = React.useMemo(() => {
        if (assigneeType !== 'INDIVIDUAL' || assigneeIds.length !== 1) return [];
        const user = users.find(u => u.id === assigneeIds[0]);
        if (!user || !user.position) return [];
        const positionOpt = masterOptions.find(o => o.type === 'POSITION' && o.label === user.position);
        if (positionOpt) {
            return masterOptions.filter(o => o.type === 'RESPONSIBILITY' && o.parentKey === positionOpt.key);
        }
        return [];
    }, [assigneeIds, assigneeType, users, masterOptions]);

    const handleSendToQC = async () => {
        if (isSendingQC) return;
        if (!isOwnerOrAssignee) {
             await showAlert('เฉพาะผู้รับผิดชอบงานนี้เท่านั้นที่สามารถส่งงานได้', '🔒 สิทธิ์ไม่เพียงพอ');
             return;
        }

        if (!initialData?.id) {
            await showAlert('กรุณาบันทึกงานครั้งแรกก่อนส่งตรวจครับ', 'แจ้งเตือน');
            return;
        }

        setIsSendingQC(true);

        try {
            // Auto-save form contents first so typed changes are safely persisted
            const savedTask = await handleSubmit();
            if (!savedTask) {
                setIsSendingQC(false);
                return;
            }
            setTaskForQC(savedTask);

            // 0. Fetch latest round from DB to prevent collisions
            const { data: reviews } = await supabase
                .from('task_reviews')
                .select('round, status')
                .eq('task_id', initialData.id)
                .order('round', { ascending: false });

            // 1. Check for pending review before even asking notes
            if (reviews?.some(r => r.status === 'PENDING')) {
                const pendingRound = reviews.find(r => r.status === 'PENDING')?.round;
                await showAlert(`ตรวจพบรายการ "Draft ${pendingRound}" ที่รอการตรวจสอบอยู่แล้วในระบบ กรุณารอการตรวจสอบรอบนี้ให้เสร็จสิ้นก่อนครับ`, 'ไม่สามารถส่งงานได้');
                return;
            }

            // Open the premium QC submission modal
            setIsQCModalOpen(true);
        } catch (err: any) {
            console.error("Submission check error:", err);
            showToast(err.message || 'ตรวจสอบข้อมูลส่งตรวจไม่สำเร็จ', 'error');
        } finally {
            setIsSendingQC(false); 
        }
    };

    const handleUserSelectWrapper = (userId: string) => {
        toggleUserSelection(userId);
        if (assigneeType === 'INDIVIDUAL') {
            const isSelecting = !assigneeIds.includes(userId);
            if (isSelecting) {
                const user = users.find(u => u.id === userId);
                if (user && user.position) {
                    setTargetPosition(user.position);
                }
            } else {
                setTargetPosition(''); 
            }
        }
    };

    const isTaskDone = isTaskCompleted(status);

    return (
        <>
            <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 h-full bg-white relative overflow-hidden text-slate-900">
                {/* Top Alert Banner for QC */}
                {isWaiting && (
                    <div className="bg-yellow-50 border-b border-yellow-100 px-6 py-3 flex items-center gap-3 animate-in slide-in-from-top duration-300 shrink-0">
                        <Lock className="w-5 h-5 text-yellow-600 shrink-0" />
                        <p className="text-sm text-yellow-800">
                            <span className="font-bold">⚠️ งานนี้อยู่ระหว่างการตรวจสอบ (Round {initialData?.reviews?.find(r => r.status === 'PENDING')?.round || initialData?.reviews?.length || 1})</span>
                            {' '}ส่งเมื่อวันที่ {initialData?.reviews?.find(r => r.status === 'PENDING')?.scheduledAt ? format(new Date(initialData.reviews.find(r => r.status === 'PENDING')!.scheduledAt), 'd MMM yyyy') : format(new Date(), 'd MMM yyyy')}
                            {qcSenderName && ` โดย ${qcSenderName}`} - ฟิลด์ข้อมูลจะถูกล็อคชั่วคราว
                        </p>
                    </div>
                )}

                <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin scrollbar-thumb-gray-200">
                    {isReadOnly && (
                        <div className="bg-slate-100 border-l-4 border-slate-400 p-4 rounded-r-lg animate-in slide-in-from-top-2">
                            <div className="flex items-center">
                                <div className="flex-shrink-0">
                                    <Eye className="h-5 w-5 text-slate-500" />
                                </div>
                                <div className="ml-3">
                                    <p className="text-sm text-slate-700">
                                        <span className="font-bold">View Only Mode:</span> คุณไม่มีสิทธิ์แก้ไขงานนี้ (เฉพาะผู้รับผิดชอบหรือ Admin)
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {error && <div className="bg-red-50 text-red-600 px-4 py-3 rounded-2xl text-sm flex items-center shadow-sm border border-red-100 animate-bounce"><AlertTriangle className="w-4 h-4 mr-2" />{error}</div>}

                    {/* Pending Extension Banner */}
                    {pendingExtension && (
                        <div className="bg-amber-50/70 border border-amber-200/80 p-4 rounded-2xl animate-in slide-in-from-top-2">
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                <div className="flex items-start gap-3 min-w-0">
                                    <div className="p-2 bg-amber-100/80 text-amber-700 rounded-xl shrink-0 mt-0.5">
                                        <CalendarIcon className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <h4 className="text-sm font-bold text-slate-800">
                                                {isAdmin ? 'มีคำขอเลื่อนกำหนดส่งรออนุมัติ' : 'กำลังรออนุมัติเลื่อนกำหนดส่ง'}
                                            </h4>
                                            {pendingExtension.approver?.name && (
                                                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg border ${
                                                    pendingExtension.approverId === currentUser?.id
                                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                        : 'bg-white text-slate-600 border-slate-200'
                                                }`}>
                                                    {pendingExtension.approverId === currentUser?.id
                                                        ? 'ส่งถึงคุณ'
                                                        : `ส่งถึง: ${pendingExtension.approver.name}${isAdmin ? ' (พิจารณาแทนได้)' : ''}`}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-700 mt-1">
                                            <span className="font-semibold">{pendingExtension.user?.name || 'ผู้รับผิดชอบงาน'}</span>{' '}
                                            ขอเลื่อนเป็นวันที่{' '}
                                            <span className="font-bold text-indigo-700 tabular-nums">
                                                {formatDisplayDate(pendingExtension.newDeadline)}
                                            </span>
                                        </p>
                                        <div className="mt-2 text-xs text-slate-600 bg-white/80 border border-amber-100 px-3 py-2 rounded-xl italic">
                                            "{pendingExtension.reason}"
                                        </div>
                                    </div>
                                </div>

                                {(isAdmin || isOwnerOrAssignee) && (
                                <div className="flex sm:flex-col gap-2 shrink-0 sm:ml-2">
                                    {isAdmin ? (
                                        <>
                                            <button
                                                type="button"
                                                disabled={isProcessingExtension}
                                                onClick={() => handleResolveExtension(pendingExtension.id, true, pendingExtension.newDeadline)}
                                                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors disabled:opacity-50"
                                            >
                                                <CheckCircle className="w-3.5 h-3.5" /> อนุมัติ
                                            </button>
                                            <button
                                                type="button"
                                                disabled={isProcessingExtension}
                                                onClick={() => handleResolveExtension(pendingExtension.id, false)}
                                                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-bold rounded-xl transition-colors disabled:opacity-50"
                                            >
                                                <XCircle className="w-3.5 h-3.5" /> ปฏิเสธ
                                            </button>
                                        </>
                                    ) : isOwnerOrAssignee ? (
                                        <>
                                            <button
                                                type="button"
                                                disabled={isProcessingExtension}
                                                onClick={() => setIsExtensionModalOpen(true)}
                                                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold rounded-xl transition-colors disabled:opacity-50"
                                            >
                                                <Pencil className="w-3.5 h-3.5" /> แก้ไขคำขอ
                                            </button>
                                            <button
                                                type="button"
                                                disabled={isProcessingExtension}
                                                onClick={() => handleCancelExtension(pendingExtension.id)}
                                                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-bold rounded-xl transition-colors disabled:opacity-50"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" /> ยกเลิกคำขอ
                                            </button>
                                        </>
                                    ) : null}
                                </div>
                                )}
                            </div>
                        </div>
                    )}

                    <fieldset disabled={isReadOnly} className={`space-y-6 ${isReadOnly ? 'opacity-95 pointer-events-none' : ''}`}>
                        
                        <GTAssigneeSelector 
                            assigneeType={assigneeType}
                            setAssigneeType={setAssigneeType}
                            assigneeIds={assigneeIds}
                            setAssigneeIds={setAssigneeIds}
                            targetPosition={targetPosition}
                            setTargetPosition={setTargetPosition}
                            activeUsers={activeUsers}
                            allUsers={users}
                            toggleUserSelection={handleUserSelectWrapper} 
                            startDate={startDate}
                            endDate={endDate}
                            isReadOnly={isReadOnly}
                        />

                        <GTHeaderInput 
                            title={title}
                            setTitle={setTitle}
                            assigneeType={assigneeType}
                            suggestedTasks={suggestedTasks} 
                        />
                        
                        {/* Script Linker with Bridge to Parent */}
                        {isCreative && (
                            <GTScriptLinker 
                                scriptId={scriptId}
                                linkedScript={linkedScript}
                                isLoadingScript={isLoadingScript}
                                onSelectScript={(id) => {
                                    setScriptId(id);
                                }}
                                onCreateScript={() => setIsCreateScriptModalOpen(true)}
                                onOpenScript={(script) => onEditScript(script.id)} // BRIDGE: Call Parent to Open Editor
                                onUnlink={() => setScriptId(undefined)}
                                currentUser={currentUser}
                            />
                        )}

                        {/* Updated Project Linker props */}
                        <GTProjectLinker 
                            projectId={contentId || ''}
                            setProjectId={(id) => handleSetParentProject(id || null)}
                            projects={projects}
                            channels={channels}
                            masterOptions={masterOptions}
                            onOpenTask={onOpenTask}
                        />

                        <GTCoreDetails 
                            description={description}
                            setDescription={setDescription}
                            priority={priority}
                            setPriority={setPriority}
                            status={status}
                            setStatus={setStatus}
                            showOnBoard={showOnBoard}
                            setShowOnBoard={setShowOnBoard}
                            taskStatusOptions={filteredStatusOptions} 
                            currentUser={currentUser}
                        />

                        <GTGuidelines 
                            caution={caution}
                            setCaution={setCaution}
                            importance={importance}
                            setImportance={setImportance}
                        />

                        {/* Tags / Hashtags Section */}
                        <CollapsibleTagInput 
                            ref={tagInputRef}
                            tags={tags} 
                            onTagsChange={setTags} 
                            placeholder="พิมพ์แท็ก (เช่น #ความรู้, #vlog) แล้วกด Enter..." 
                        />

                        <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                            <TaskAssets 
                                assets={assets}
                                onAdd={addAsset}
                                onDelete={removeAsset}
                                onUpdateAsset={updateAsset}
                            />
                        </div>

                        <GTGamification 
                            difficulty={difficulty}
                            setDifficulty={setDifficulty}
                            estimatedHours={estimatedHours}
                            setEstimatedHours={setEstimatedHours}
                        />

                        <GTDateScheduler 
                            startDate={startDate}
                            setStartDate={setStartDate}
                            endDate={endDate}
                            setEndDate={setEndDate}
                            scheduledTime={scheduledTime}
                            setScheduledTime={setScheduledTime}
                            isEndDateLocked={!!initialData && !isAdmin}
                            pendingExtension={pendingExtension}
                            onRequestExtension={() => setIsExtensionModalOpen(true)}
                        />
                    </fieldset>
                </div>
                    
                <div className="bg-white shrink-0 z-30 px-3 sm:px-5 py-2 sm:py-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-2.5 border-t border-gray-100">
                    <ContentActionFooter 
                        mode={initialData ? 'EDIT' : 'CREATE'}
                        onCancel={onClose}
                        onDelete={initialData && onDelete && canDeleteTask(initialData, currentUser) ? (async () => { const result = await onDelete(initialData.id); if (result !== false) onClose(); }) : undefined}
                        onSendQC={handleSendToQC}
                        isSaving={Boolean(isSaving)}
                        isSendingQC={isSendingQC}
                        canSendQC={isOwnerOrAssignee}
                        isReadOnly={isReadOnly}
                        showSendQC={Boolean(initialData && !isTaskDone && status !== 'WAITING')}
                        showDelete={Boolean(initialData && onDelete && canDeleteTask(initialData, currentUser))}
                    />
                </div>
            </form>

            {/* Create Script Modal - Moved OUTSIDE the form */}
            <CreateScriptModal 
                isOpen={isCreateScriptModalOpen}
                onClose={() => setIsCreateScriptModalOpen(false)}
                onSubmit={handleCreateScriptSubmit}
                channels={channels}
                masterOptions={masterOptions}
                users={users}
                currentUser={currentUser || { id: '', name: '', role: 'MEMBER' } as User}
            />

            {/* Deadline Extension Modal */}
            <DeadlineExtensionModal 
                isOpen={isExtensionModalOpen}
                onClose={() => setIsExtensionModalOpen(false)}
                onSubmit={handleRequestExtension}
                onUpdate={handleUpdateExtension}
                onCancelRequest={handleCancelExtension}
                existingRequest={pendingExtension}
                isSubmitting={isProcessingExtension}
                currentEndDate={endDate}
                users={users}
                masterOptions={masterOptions}
                currentUser={currentUser}
            />

            {/* Premium QC Submission Modal */}
            {initialData && currentUser && (
                <QCSubmissionModal
                    isOpen={isQCModalOpen}
                    onClose={() => setIsQCModalOpen(false)}
                    onSubmit={handleConfirmQCSubmit}
                    task={taskForQC || initialData}
                    users={users}
                    masterOptions={masterOptions}
                    currentUser={currentUser}
                    assets={assets}
                />
            )}
        </>
    );
};

export default GeneralTaskInputs;
