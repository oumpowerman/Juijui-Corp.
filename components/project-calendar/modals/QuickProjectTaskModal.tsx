import React, { useState, useEffect, useMemo } from 'react';
import { format, differenceInCalendarDays, addDays } from 'date-fns';
import {
    CalendarPlus,
    Plus,
    Loader2,
    ExternalLink,
    BellRing,
    Diamond,
    AlertTriangle,
    RefreshCw,
    Layers,
    GitBranch,
    Compass,
} from 'lucide-react';
import { Task, User, MasterOption, Priority, ProjectWorkstream, TaskChecklistItem } from '../../../types';
import { Project, ProjectPhase } from '../../../types/project';
import { getProjectColorPreset } from '../../../constants/projectConstants';
import { useProjectCatalog } from '../../../hooks/useProjectCatalog';
import { findTaskDependencyConflict } from '../../../utils/projectPortfolioUtils';
import FilterDropdown, { type FilterOption } from '../../common/FilterDropdown';
import PastelDateTrigger from '../PastelDateTrigger';
import QuickTaskAssigneePicker from './QuickTaskAssigneePicker';
import QuickTaskChecklistEditor from './QuickTaskChecklistEditor';
import BaseModal from '../../ui/BaseModal';

interface QuickProjectTaskModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialDate?: Date | null;
    defaultProjectId?: string | null;
    defaultPhaseId?: string | null;
    editingTask?: Task | null;
    projects: Project[];
    projectById: Map<string, Project>;
    phases?: ProjectPhase[];
    allProjectTasks?: Task[];
    users: User[];
    currentUser: User;
    masterOptions: MasterOption[];
    onSave: (task: Task) => Promise<boolean | void> | void;
    onOpenFullTaskModal?: (task: Task) => void;
    onRequestCreateProject: () => void;
    onSelectedProjectChange?: (projectId: string) => void;
}

const PRIORITIES: readonly { key: Priority; label: string }[] = [
    { key: 'LOW', label: 'ต่ำ' },
    { key: 'MEDIUM', label: 'ปกติ' },
    { key: 'HIGH', label: 'สูง' },
    { key: 'URGENT', label: 'ด่วนมาก' },
];

const toDateInput = (d: Date): string => format(d, 'yyyy-MM-dd');

const parseDateInput = (str: string): Date => {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
};

export const QuickProjectTaskModal: React.FC<QuickProjectTaskModalProps> = ({
    isOpen,
    onClose,
    initialDate,
    defaultProjectId,
    defaultPhaseId,
    editingTask,
    projects,
    projectById,
    phases = [],
    allProjectTasks = [],
    users,
    currentUser,
    masterOptions,
    onSave,
    onOpenFullTaskModal,
    onRequestCreateProject,
    onSelectedProjectChange,
}) => {
    const isEdit = Boolean(editingTask?.id);

    const statusOptions = useMemo(() => {
        const fromMaster = masterOptions
            .filter((o) => o.type === 'TASK_STATUS' && o.isActive)
            .sort((a, b) => a.sortOrder - b.sortOrder);
        if (fromMaster.length > 0) {
            return fromMaster.map((o) => ({
                key: o.key,
                label: o.label.replace(/^\d+\s*/, ''),
            }));
        }
        return [
            { key: 'TODO', label: 'รอดำเนินการ' },
            { key: 'DOING', label: 'กำลังทำ' },
            { key: 'WAITING', label: 'รอตรวจ / รออนุมัติ' },
            { key: 'DONE', label: 'เสร็จสิ้น' },
        ];
    }, [masterOptions]);

    const activeUsers = useMemo(
        () => users.filter((u) => u.isActive !== false),
        [users]
    );

    const selectableProjects = useMemo(() => {
        const map = new Map<string, Project>();
        projects.forEach((p) => {
            if (p.status !== 'ARCHIVED') map.set(p.id, p);
        });
        if (defaultProjectId && projectById.has(defaultProjectId)) {
            const def = projectById.get(defaultProjectId);
            if (def) map.set(def.id, def);
        }
        if (editingTask?.projectId && projectById.has(editingTask.projectId)) {
            const ep = projectById.get(editingTask.projectId);
            if (ep) map.set(ep.id, ep);
        }
        return Array.from(map.values()).sort((a, b) => Number(b.isPinned) - Number(a.isPinned));
    }, [defaultProjectId, editingTask?.projectId, projectById, projects]);

    const [projectId, setProjectId] = useState<string>('');
    const [phaseId, setPhaseId] = useState<string>('');
    const [workstream, setWorkstream] = useState<ProjectWorkstream>('GENERAL');
    const [checklistItems, setChecklistItems] = useState<TaskChecklistItem[]>([]);
    const [dependsOnTaskId, setDependsOnTaskId] = useState<string>('');
    const [isMilestone, setIsMilestone] = useState<boolean>(false);
    const [title, setTitle] = useState<string>('');
    const [startDateStr, setStartDateStr] = useState<string>(() => toDateInput(new Date()));
    const [endDateStr, setEndDateStr] = useState<string>(() => toDateInput(new Date()));
    const [status, setStatus] = useState<string>('TODO');
    const [priority, setPriority] = useState<Priority>('MEDIUM');
    const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
    const [showOnBoard, setShowOnBoard] = useState<boolean>(true);
    const [description, setDescription] = useState<string>('');
    const [formError, setFormError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

    useEffect(() => {
        if (!isOpen) return;
        setFormError(null);
        setIsSubmitting(false);

        if (editingTask) {
            const nextProjId =
                editingTask.projectId || defaultProjectId || selectableProjects[0]?.id || '';
            setProjectId(nextProjId);
            setPhaseId(editingTask.phaseId || '');
            setWorkstream(editingTask.workstream || 'GENERAL');
            setChecklistItems(editingTask.checklistItems ? [...editingTask.checklistItems] : []);
            setDependsOnTaskId(editingTask.dependsOnTaskId || '');
            setIsMilestone(Boolean(editingTask.isMilestone));
            setTitle(editingTask.title || '');
            const s = editingTask.startDate ? new Date(editingTask.startDate) : new Date();
            const e = editingTask.endDate ? new Date(editingTask.endDate) : s;
            setStartDateStr(toDateInput(s));
            setEndDateStr(toDateInput(e < s ? s : e));
            setStatus(String(editingTask.status || statusOptions[0]?.key || 'TODO'));
            setPriority(editingTask.priority || 'MEDIUM');
            setAssigneeIds(editingTask.assigneeIds || []);
            setShowOnBoard(editingTask.showOnBoard !== false);
            setDescription(editingTask.description || '');
        } else {
            const baseDate = initialDate || new Date();
            const nextProjId = defaultProjectId || selectableProjects[0]?.id || '';
            setProjectId(nextProjId);
            setPhaseId(defaultPhaseId || '');
            setWorkstream('GENERAL');
            setChecklistItems([]);
            setDependsOnTaskId('');
            setIsMilestone(false);
            setTitle('');
            setStartDateStr(toDateInput(baseDate));
            setEndDateStr(toDateInput(baseDate));
            setStatus(statusOptions[0]?.key || 'TODO');
            setPriority('MEDIUM');
            setAssigneeIds(currentUser.id ? [currentUser.id] : []);
            setShowOnBoard(true);
            setDescription('');
        }
    }, [
        currentUser.id,
        defaultPhaseId,
        defaultProjectId,
        editingTask,
        initialDate,
        isOpen,
        selectableProjects,
        statusOptions,
    ]);

    useEffect(() => {
        if (isOpen && !projectId && selectableProjects.length > 0) {
            setProjectId(selectableProjects[0].id);
        }
    }, [isOpen, projectId, selectableProjects]);

    useEffect(() => {
        if (!isOpen || !projectId) return;
        onSelectedProjectChange?.(projectId);
    }, [isOpen, onSelectedProjectChange, projectId]);

    const projectOptions = useMemo<FilterOption[]>(
        () =>
            selectableProjects.map((p) => {
                const preset = getProjectColorPreset(p.color);
                return {
                    key: p.id,
                    label: p.name,
                    subLabel: p.code || undefined,
                    icon: <span className={`w-2.5 h-2.5 rounded-full ${preset.swatchBg}`} />,
                };
            }),
        [selectableProjects]
    );

    const projectPhases = useMemo(
        () =>
            phases
                .filter((p) => p.projectId === projectId)
                .sort((a, b) => a.sortOrder - b.sortOrder),
        [phases, projectId]
    );

    const phaseOptions = useMemo<FilterOption[]>(
        () =>
            projectPhases.map((p) => ({
                key: p.id,
                label: p.name,
                subLabel: p.targetDate ? format(p.targetDate, 'd/M/yy') : undefined,
            })),
        [projectPhases]
    );

    const candidatePredecessorTasks = useMemo(
        () =>
            allProjectTasks.filter(
                (t) => t.projectId === projectId && t.id !== editingTask?.id && !t.isUnscheduled
            ),
        [allProjectTasks, editingTask?.id, projectId]
    );

    const predecessorOptions = useMemo<FilterOption[]>(
        () =>
            candidatePredecessorTasks.map((t) => ({
                key: t.id,
                label: t.title,
                subLabel: t.endDate ? `จบ ${format(new Date(t.endDate), 'd/M')}` : undefined,
            })),
        [candidatePredecessorTasks]
    );

    const statusDropdownOptions = useMemo<FilterOption[]>(
        () => statusOptions.map((o) => ({ key: o.key, label: o.label })),
        [statusOptions]
    );

    const priorityDropdownOptions = useMemo<FilterOption[]>(
        () => PRIORITIES.map((p) => ({ key: p.key, label: p.label })),
        []
    );

    const { workstreams } = useProjectCatalog();

    const workstreamDropdownOptions = useMemo<FilterOption[]>(
        () =>
            workstreams.map((ws) => ({
                key: ws.key,
                label: ws.label,
                icon: <span className={`w-2.5 h-2.5 rounded-full ${ws.dotClass}`} />,
            })),
        [workstreams]
    );

    const durationDays = useMemo(() => {
        if (!startDateStr || !endDateStr) return 1;
        const diff = differenceInCalendarDays(
            parseDateInput(endDateStr),
            parseDateInput(startDateStr)
        );
        return Math.max(1, diff + 1);
    }, [endDateStr, startDateStr]);

    const dependencyConflict = useMemo(() => {
        if (!dependsOnTaskId || !startDateStr || !endDateStr) return null;
        return findTaskDependencyConflict(
            {
                id: editingTask?.id || 'draft-task',
                title: title || 'งานใหม่',
                description: description.trim(),
                type: 'TASK',
                status,
                priority,
                tags: [],
                assigneeIds,
                startDate: parseDateInput(startDateStr),
                endDate: parseDateInput(endDateStr),
                dependsOnTaskId,
            },
            candidatePredecessorTasks
        );
    }, [
        assigneeIds,
        candidatePredecessorTasks,
        dependsOnTaskId,
        description,
        editingTask?.id,
        endDateStr,
        priority,
        startDateStr,
        status,
        title,
    ]);

    const handleProjectSelect = (nextProjId: string) => {
        if (!nextProjId || nextProjId === 'ALL') return;
        setProjectId(nextProjId);
        setPhaseId('');
        setDependsOnTaskId('');
    };

    const toggleAssignee = (uid: string) => {
        setAssigneeIds((prev) =>
            prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
        );
    };

    const handleStartDateChange = (nextStart: string) => {
        if (!nextStart) return;
        setStartDateStr(nextStart);
        if (endDateStr && nextStart > endDateStr) {
            setEndDateStr(nextStart);
        }
    };

    const handleEndDateChange = (nextEnd: string) => {
        if (!nextEnd) return;
        setEndDateStr(nextEnd < startDateStr ? startDateStr : nextEnd);
    };

    const handleShiftAfterPredecessor = () => {
        if (!dependencyConflict) return;
        const predEnd = new Date(
            dependencyConflict.predecessor.endDate || dependencyConflict.predecessor.startDate
        );
        const shiftedStart = addDays(predEnd, 1);
        const shiftedEnd = addDays(shiftedStart, Math.max(0, durationDays - 1));
        setStartDateStr(toDateInput(shiftedStart));
        setEndDateStr(toDateInput(shiftedEnd));
    };

    const handleSubmit = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        const trimmedTitle = title.trim();
        if (!projectId) {
            setFormError('กรุณาเลือกโปรเจกต์ก่อนบันทึก');
            return;
        }
        if (!trimmedTitle) {
            setFormError('กรุณาระบุชื่อขั้นตอนงาน');
            return;
        }
        if (endDateStr < startDateStr) {
            setFormError('วันสิ้นสุดต้องไม่น้อยกว่าวันเริ่มต้น');
            return;
        }

        setFormError(null);
        setIsSubmitting(true);
        try {
            const startDate = parseDateInput(startDateStr);
            const endDate = parseDateInput(endDateStr);

            const taskPayload: Task & { _isNewImport?: boolean } = editingTask
                ? {
                      ...editingTask,
                      type: editingTask.type || 'TASK',
                      title: trimmedTitle,
                      description: description.trim(),
                      status,
                      priority,
                      startDate,
                      endDate,
                      assigneeIds,
                      projectId,
                      phaseId: phaseId || null,
                      workstream,
                      checklistItems,
                      dependsOnTaskId: dependsOnTaskId || null,
                      isMilestone,
                      showOnBoard,
                      isUnscheduled: false,
                  }
                : {
                      id: crypto.randomUUID(),
                      type: 'TASK',
                      title: trimmedTitle,
                      description: description.trim(),
                      status,
                      priority,
                      tags: [],
                      startDate,
                      endDate,
                      assigneeIds,
                      projectId,
                      phaseId: phaseId || null,
                      workstream,
                      checklistItems,
                      dependsOnTaskId: dependsOnTaskId || null,
                      isMilestone,
                      showOnBoard,
                      isUnscheduled: false,
                      _isNewImport: true,
                  };

            const savedResult = await onSave(taskPayload);
            if (savedResult === false) return;
            onClose();
        } finally {
            setIsSubmitting(false);
        }
    };

    const selectedProject = projectId ? projectById.get(projectId) : undefined;

    const footerContent = (
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
            {isEdit && editingTask && onOpenFullTaskModal ? (
                <button
                    type="button"
                    onClick={() => {
                        onClose();
                        onOpenFullTaskModal(editingTask);
                    }}
                    className="w-full sm:w-auto px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-50 rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                    <ExternalLink className="w-3.5 h-3.5" />
                    เปิดรายละเอียดงานแบบเต็ม
                </button>
            ) : (
                <div className="hidden sm:block" />
            )}

            <div className="flex flex-col-reverse sm:flex-row items-center gap-2">
                <button
                    type="button"
                    onClick={onClose}
                    disabled={isSubmitting}
                    className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-pink-200/80 hover:bg-rose-50/60 rounded-xl"
                >
                    ยกเลิก
                </button>
                <button
                    type="button"
                    onClick={() => handleSubmit()}
                    disabled={isSubmitting || !title.trim() || !projectId}
                    className="w-full sm:w-auto px-4 py-2 text-xs font-bold text-rose-950 bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 hover:from-rose-300/90 hover:to-violet-300/90 border border-rose-300/75 rounded-xl inline-flex items-center justify-center gap-1.5 shadow-2xs disabled:opacity-50"
                >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isEdit ? 'บันทึกการแก้ไข' : 'เพิ่มลงปฏิทิน'}</span>
                </button>
            </div>
        </div>
    );

    return (
        <BaseModal
            isOpen={isOpen}
            onClose={onClose}
            tone="pastel"
            title={isEdit ? 'แก้ไขขั้นตอนงานโปรเจกต์' : 'เพิ่มขั้นตอนงานโปรเจกต์'}
            subtitle={
                selectedProject
                    ? `${selectedProject.code ? `[${selectedProject.code}] ` : ''}${selectedProject.name}`
                    : 'วางแผนช่วงวัน เฟสงาน และผู้รับผิดชอบ'
            }
            headerIcon={
                <div className="w-8 h-8 rounded-xl bg-white/90 border border-pink-200/80 text-rose-500 flex items-center justify-center shadow-2xs">
                    <CalendarPlus className="w-4 h-4" />
                </div>
            }
            footer={footerContent}
            size="2xl"
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                {formError && (
                    <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                        {formError}
                    </div>
                )}

                {/* Project Selector */}
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-semibold text-slate-700">
                            โปรเจกต์ <span className="text-rose-500">*</span>
                        </label>
                        <button
                            type="button"
                            onClick={onRequestCreateProject}
                            className="text-[11px] font-semibold text-violet-700 hover:text-violet-900 inline-flex items-center gap-1"
                        >
                            <Plus className="w-3 h-3" />
                            สร้างโปรเจกต์ใหม่
                        </button>
                    </div>

                    {selectableProjects.length === 0 ? (
                        <div className="p-3 rounded-xl border border-dashed border-pink-200 bg-rose-50/30 text-center space-y-2">
                            <p className="text-xs text-slate-500">ยังไม่มีโปรเจกต์ให้เลือก</p>
                            <button
                                type="button"
                                onClick={onRequestCreateProject}
                                className="px-3 py-1.5 text-xs font-bold text-rose-950 bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 hover:from-rose-300/90 hover:to-violet-300/90 border border-rose-300/75 rounded-lg inline-flex items-center gap-1"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                สร้างโปรเจกต์แรก
                            </button>
                        </div>
                    ) : (
                        <FilterDropdown
                            label="เลือกโปรเจกต์"
                            value={projectId}
                            onChange={handleProjectSelect}
                            options={projectOptions}
                            showAllOption={false}
                            clearable={false}
                            searchable
                            usePortal
                            portalZIndexClass="z-[75]"
                            size="sm"
                            accent="pastel"
                            panelWidthClass="w-80"
                            buttonClassName="w-full min-h-[38px]"
                        />
                    )}
                </div>

                {/* Task Title */}
                <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">
                        ชื่อขั้นตอนงาน <span className="text-rose-500">*</span>
                    </label>
                    <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="เช่น Final Draft Logo, ตรวจเสื้อตัวอย่างรอบ 1"
                        autoFocus
                        required
                        className="w-full px-3 py-2 text-xs sm:text-sm font-semibold bg-white border border-pink-200/80 rounded-xl text-slate-900 focus:outline-none focus:border-violet-400"
                    />
                </div>

                {/* Workstream, Phase & Predecessor Dependency */}
                {projectId && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="space-y-1">
                            <label className="block text-xs font-semibold text-slate-700">สายงาน (Workstream)</label>
                            <FilterDropdown
                                label="เลือกสายงาน"
                                value={workstream}
                                onChange={(val) => {
                                    if (val && val !== 'ALL') setWorkstream(val as ProjectWorkstream);
                                }}
                                options={workstreamDropdownOptions}
                                icon={<Compass className="w-3.5 h-3.5" />}
                                showAllOption={false}
                                clearable={false}
                                searchable={workstreams.length > 6}
                                usePortal
                                portalZIndexClass="z-[75]"
                                size="sm"
                                accent="pastel"
                                panelWidthClass="w-72"
                                buttonClassName="w-full min-h-[38px]"
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="block text-xs font-semibold text-slate-700">เฟสงาน (Phase)</label>
                            <FilterDropdown
                                label="ไม่ระบุเฟส"
                                value={phaseId}
                                onChange={(val) => setPhaseId(val === 'ALL' ? '' : val)}
                                options={phaseOptions}
                                icon={<Layers className="w-3.5 h-3.5" />}
                                showAllOption={false}
                                clearable
                                searchable={projectPhases.length > 5}
                                usePortal
                                portalZIndexClass="z-[75]"
                                size="sm"
                                accent="pastel"
                                panelWidthClass="w-72"
                                buttonClassName="w-full min-h-[38px]"
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="block text-xs font-semibold text-slate-700">งานรอก่อนหน้า</label>
                            <FilterDropdown
                                label="ไม่มีงานรอก่อนหน้า"
                                value={dependsOnTaskId}
                                onChange={(val) => setDependsOnTaskId(val === 'ALL' ? '' : val)}
                                options={predecessorOptions}
                                icon={<GitBranch className="w-3.5 h-3.5" />}
                                showAllOption={false}
                                clearable
                                searchable
                                usePortal
                                portalZIndexClass="z-[75]"
                                size="sm"
                                accent="pastel"
                                panelWidthClass="w-80"
                                buttonClassName="w-full min-h-[38px]"
                            />
                        </div>
                    </div>
                )}

                {/* Dependency Conflict Banner */}
                {dependencyConflict && (
                    <div className="px-3 py-2.5 rounded-xl bg-rose-50/90 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-800">
                        <div className="flex items-start gap-2 min-w-0">
                            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                            <span className="leading-snug">
                                วันเริ่มทับซ้อนกับงานก่อนหน้า{' '}
                                <strong>"{dependencyConflict.predecessor.title}"</strong> (เร็วกว่ากำหนด{' '}
                                {dependencyConflict.overlapDays} วัน)
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={handleShiftAfterPredecessor}
                            className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 hover:bg-rose-100 text-rose-700 font-semibold text-[11px] inline-flex items-center gap-1 shrink-0 transition-colors"
                        >
                            <RefreshCw className="w-3 h-3" />
                            เลื่อนต่ออัตโนมัติ
                        </button>
                    </div>
                )}

                {/* Date Range via PastelDateTrigger */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            วันเริ่มต้น
                        </label>
                        <PastelDateTrigger
                            value={startDateStr}
                            onChange={handleStartDateChange}
                            clearable={false}
                            title="เลือกวันเริ่มต้นขั้นตอนงาน"
                        />
                    </div>
                    <div className="space-y-1">
                        <div className="flex items-center justify-between">
                            <label className="block text-xs font-semibold text-slate-700">
                                วันสิ้นสุด
                            </label>
                            <span className="text-[11px] font-semibold text-rose-600 tabular-nums">
                                {durationDays} วัน
                            </span>
                        </div>
                        <PastelDateTrigger
                            value={endDateStr}
                            onChange={handleEndDateChange}
                            minDateStr={startDateStr}
                            clearable={false}
                            title="เลือกวันสิ้นสุดขั้นตอนงาน"
                        />
                    </div>
                </div>

                {/* Status & Priority via FilterDropdown */}
                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            สถานะงาน
                        </label>
                        <FilterDropdown
                            label="สถานะงาน"
                            value={status}
                            onChange={(val) => {
                                if (val && val !== 'ALL') setStatus(val);
                            }}
                            options={statusDropdownOptions}
                            showAllOption={false}
                            clearable={false}
                            searchable={false}
                            usePortal
                            portalZIndexClass="z-[75]"
                            size="sm"
                            accent="pastel"
                            panelWidthClass="w-56"
                            buttonClassName="w-full min-h-[38px]"
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            ความสำคัญ
                        </label>
                        <FilterDropdown
                            label="ความสำคัญ"
                            value={priority}
                            onChange={(val) => {
                                if (val && val !== 'ALL') setPriority(val as Priority);
                            }}
                            options={priorityDropdownOptions}
                            showAllOption={false}
                            clearable={false}
                            searchable={false}
                            usePortal
                            portalZIndexClass="z-[75]"
                            size="sm"
                            accent="pastel"
                            panelWidthClass="w-48"
                            buttonClassName="w-full min-h-[38px]"
                        />
                    </div>
                </div>

                {/* QA & Sub-task Checklist Editor */}
                <QuickTaskChecklistEditor
                    items={checklistItems}
                    onChange={setChecklistItems}
                    activeWorkstream={workstream}
                />

                {/* Assignees (Searchable 2-3 Column Card Grid) */}
                <QuickTaskAssigneePicker
                    users={activeUsers}
                    currentUserId={currentUser.id}
                    selectedIds={assigneeIds}
                    onToggle={toggleAssignee}
                    onClearAll={() => setAssigneeIds([])}
                />

                {/* Milestone + Show On Main Workboard Toggles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-amber-50/55 border border-amber-200/75 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={isMilestone}
                            onChange={(e) => setIsMilestone(e.target.checked)}
                            className="mt-0.5 rounded border-amber-300 text-amber-500 focus:ring-amber-400"
                        />
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                                <Diamond className="w-3.5 h-3.5 text-amber-600 fill-amber-200 shrink-0" />
                                <span>เป็น Milestone สำคัญ</span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                                แสดงสัญลักษณ์จุดตรวจหลักบนแถบปฏิทิน
                            </p>
                        </div>
                    </label>

                    <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-gradient-to-r from-rose-50/75 via-white to-sky-50/75 border border-pink-200/70 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={showOnBoard}
                            onChange={(e) => setShowOnBoard(e.target.checked)}
                            className="mt-0.5 rounded border-pink-300 text-pink-500 focus:ring-pink-400"
                        />
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                                <BellRing className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                <span>ซิงก์ขึ้นบอร์ดงานหลัก</span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                                แจ้งเตือนเดดไลน์บน Dashboard และทีม
                            </p>
                        </div>
                    </label>
                </div>

                {/* Description */}
                <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">
                        รายละเอียดเพิ่มเติม
                    </label>
                    <textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        rows={2}
                        placeholder="ลิงก์ไฟล์อ้างอิง หรือข้อกำหนดของขั้นตอนนี้..."
                        className="w-full px-3 py-2 text-xs bg-white border border-pink-200/80 rounded-xl text-slate-800 focus:outline-none focus:border-violet-400 resize-none"
                    />
                </div>
            </form>
        </BaseModal>
    );
};

export default QuickProjectTaskModal;
