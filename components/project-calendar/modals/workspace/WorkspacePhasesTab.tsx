import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
    AlertCircle,
    ArrowRight,
    Check,
    CheckCircle2,
    CheckSquare,
    Clapperboard,
    Columns3,
    Diamond,
    Layers,
    List,
    Plus,
    RefreshCw,
    Trash2,
} from 'lucide-react';
import { addDays, differenceInCalendarDays, format } from 'date-fns';
import { ProjectWorkstream, Task } from '../../../../types';
import { ProjectPhase, ProjectPhaseStatus } from '../../../../types/project';
import { PROJECT_PHASE_STATUS_META } from '../../../../constants/projectConstants';
import { useProjectCatalog } from '../../../../hooks/useProjectCatalog';
import { isTaskCompleted } from '../../../../constants';
import {
    findTaskDependencyConflict,
    getTaskChecklistStats,
} from '../../../../utils/projectPortfolioUtils';
import { formatDisplayDate } from '../../../ui/DatePickerModal';
import PastelDateTrigger from '../../PastelDateTrigger';
import FilterDropdown, { type FilterOption } from '../../../common/FilterDropdown';
import { PROJECT_CAL_SPRING } from '../../motion/projectCalendarMotion';
import WorkspacePipelineBoard from './WorkspacePipelineBoard';
import WorkspacePhasesEmptyState from './WorkspacePhasesEmptyState';
import { type WorkspacePhasePack } from '../../../../constants/projectWorkspacePresets';

interface WorkspacePhasesTabProps {
    projectId: string;
    projectCategory?: string;
    phases: ProjectPhase[];
    projectTasks: Task[];
    isLoading: boolean;
    error: string | null;
    isMissingEnterpriseTables?: boolean;
    onRetry: () => void;
    onAddPhase: (projectId: string, name: string, targetDate?: Date | null) => Promise<ProjectPhase | null>;
    onUpdatePhaseStatus: (phaseId: string, status: ProjectPhaseStatus) => Promise<void>;
    onDeletePhase: (phaseId: string) => Promise<void>;
    onQuickCreateTaskInPhase: (phaseId: string | null) => void;
    onSelectTask: (task: Task) => void;
    onToggleTaskDone?: (task: Task) => Promise<void> | void;
    onShiftTaskAfterPredecessor: (task: Task, predecessor: Task) => Promise<void>;
}

const PHASE_STATUS_OPTIONS: FilterOption[] = (
    Object.values(PROJECT_PHASE_STATUS_META) as Array<{
        key: ProjectPhaseStatus;
        label: string;
        dotClass: string;
    }>
).map((m) => ({
    key: m.key,
    label: m.label,
    icon: <span className={`w-2 h-2 rounded-full ${m.dotClass}`} />,
}));

const resolveWorkstream = (task: Task): ProjectWorkstream =>
    task.workstream || (task.type === 'CONTENT' ? 'CONTENT_ADS' : 'GENERAL');

export const WorkspacePhasesTab: React.FC<WorkspacePhasesTabProps> = ({
    projectId,
    projectCategory,
    phases,
    projectTasks,
    isLoading,
    error,
    isMissingEnterpriseTables = false,
    onRetry,
    onAddPhase,
    onUpdatePhaseStatus,
    onDeletePhase,
    onQuickCreateTaskInPhase,
    onSelectTask,
    onToggleTaskDone,
    onShiftTaskAfterPredecessor,
}) => {
    const [phaseName, setPhaseName] = useState('');
    const [phaseTargetDate, setPhaseTargetDate] = useState('');
    const [isCreating, setIsCreating] = useState(false);
    const [applyingPackKey, setApplyingPackKey] = useState<string | null>(null);
    const [viewMode, setViewMode] = useState<'LIST' | 'PIPELINE'>('LIST');
    const [selectedWorkstream, setSelectedWorkstream] = useState<ProjectWorkstream | 'ALL'>('ALL');

    const handleApplyPhasePack = async (pack: WorkspacePhasePack) => {
        if (applyingPackKey) return;
        setApplyingPackKey(pack.key);
        try {
            for (const name of pack.phases) {
                const created = await onAddPhase(projectId, name, null);
                if (!created) break;
            }
        } finally {
            setApplyingPackKey(null);
        }
    };

    const workstreamCounts = useMemo(() => {
        const counts = new Map<ProjectWorkstream, number>();
        projectTasks.forEach((t) => {
            const ws = resolveWorkstream(t);
            counts.set(ws, (counts.get(ws) || 0) + 1);
        });
        return counts;
    }, [projectTasks]);

    const filteredProjectTasks = useMemo(() => {
        if (selectedWorkstream === 'ALL') return projectTasks;
        return projectTasks.filter((t) => resolveWorkstream(t) === selectedWorkstream);
    }, [projectTasks, selectedWorkstream]);

    const tasksByPhase = useMemo(() => {
        const grouped = new Map<string, Task[]>();
        const ungrouped: Task[] = [];
        filteredProjectTasks.forEach((t) => {
            if (t.phaseId && phases.some((p) => p.id === t.phaseId)) {
                const arr = grouped.get(t.phaseId) || [];
                arr.push(t);
                grouped.set(t.phaseId, arr);
            } else {
                ungrouped.push(t);
            }
        });
        return { grouped, ungrouped };
    }, [filteredProjectTasks, phases]);

    const handleCreatePhase = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!phaseName.trim()) return;
        setIsCreating(true);
        const target = phaseTargetDate ? new Date(`${phaseTargetDate}T00:00:00`) : null;
        const created = await onAddPhase(projectId, phaseName.trim(), target);
        if (created) {
            setPhaseName('');
            setPhaseTargetDate('');
        }
        setIsCreating(false);
    };

    const { allWorkstreams, resolveWorkstreamMeta } = useProjectCatalog();

    const renderTaskRow = (task: Task) => {
        const done = isTaskCompleted(task.status as string);
        const isContent = task.type === 'CONTENT';
        const wsMeta = resolveWorkstreamMeta(resolveWorkstream(task));
        const checklist = getTaskChecklistStats(task);
        const conflict = findTaskDependencyConflict(task, projectTasks);
        const predecessor = task.dependsOnTaskId
            ? projectTasks.find((t) => t.id === task.dependsOnTaskId)
            : undefined;
        const durDays = Math.max(
            1,
            differenceInCalendarDays(
                new Date(task.endDate || task.startDate),
                new Date(task.startDate || task.endDate)
            ) + 1
        );

        return (
            <div
                key={task.id}
                className="px-3 py-2.5 rounded-xl border border-pink-100/75 bg-white hover:bg-rose-50/40 transition-colors space-y-1.5"
            >
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                        {!isContent && onToggleTaskDone ? (
                            <button
                                type="button"
                                onClick={() => onToggleTaskDone(task)}
                                aria-label={done ? 'ยกเลิกสถานะเสร็จ' : 'ทำเครื่องหมายเสร็จสิ้น'}
                                className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                    done
                                        ? 'bg-emerald-500 border-emerald-500 text-white'
                                        : 'bg-white border-pink-300 text-transparent hover:border-violet-400'
                                }`}
                            >
                                <Check className="w-2.5 h-2.5" />
                            </button>
                        ) : task.isMilestone ? (
                            <Diamond
                                className={`w-3.5 h-3.5 shrink-0 ${
                                    done ? 'text-emerald-500 fill-emerald-100' : 'text-amber-500 fill-amber-100'
                                }`}
                            />
                        ) : (
                            <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                    done ? 'bg-emerald-400' : 'bg-violet-400'
                                }`}
                            />
                        )}
                        <button
                            type="button"
                            onClick={() => onSelectTask(task)}
                            className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
                        >
                            {task.isMilestone && !isContent && onToggleTaskDone && (
                                <Diamond className="w-3 h-3 shrink-0 text-amber-500 fill-amber-100" />
                            )}
                            <span
                                className={`text-xs font-semibold truncate ${
                                    done ? 'line-through text-slate-400' : 'text-slate-800'
                                }`}
                            >
                                {task.title}
                            </span>
                            <span className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold shrink-0 ${wsMeta.textClass}`}>
                                · <span className={`w-1.5 h-1.5 rounded-full ${wsMeta.dotClass}`} />
                                {wsMeta.shortLabel}
                            </span>
                            {isContent && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-violet-600 shrink-0">
                                    · <Clapperboard className="w-2.5 h-2.5" /> Content
                                </span>
                            )}
                        </button>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                        {checklist.total > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-violet-700 tabular-nums">
                                <CheckSquare className="w-3 h-3 text-violet-500" />
                                {checklist.done}/{checklist.total}
                            </span>
                        )}
                        <span className="text-[11px] text-slate-500 tabular-nums">
                            {formatDisplayDate(task.startDate)} · {durDays} วัน
                        </span>
                    </div>
                </div>

                {predecessor && !conflict && (
                    <p className="text-[11px] text-slate-400 pl-6 truncate">
                        ต่อจาก: {predecessor.title}
                    </p>
                )}

                {conflict && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200/80 text-[11px] text-rose-800">
                        <span className="flex items-center gap-1.5 min-w-0">
                            <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span className="truncate">
                                รอ: <strong>{conflict.predecessor.title}</strong> (เหลื่อม {conflict.overlapDays} วัน)
                            </span>
                        </span>
                        <button
                            type="button"
                            onClick={() => onShiftTaskAfterPredecessor(task, conflict.predecessor)}
                            className="px-2 py-0.5 rounded-md bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 font-semibold flex items-center gap-1 shrink-0 transition-colors"
                        >
                            เลื่อนต่ออัตโนมัติ
                            <ArrowRight className="w-3 h-3" />
                        </button>
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="flex-1 flex flex-col space-y-3.5 min-h-full">
            {/* View Mode Toggle + Workstream Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 overflow-x-auto ultra-slim-scroll max-w-full">
                    <button
                        type="button"
                        onClick={() => setSelectedWorkstream('ALL')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border shrink-0 transition-colors ${
                            selectedWorkstream === 'ALL'
                                ? 'bg-pink-100/90 border-pink-200 text-rose-950'
                                : 'bg-white border-pink-100 text-slate-600 hover:bg-rose-50/50'
                        }`}
                    >
                        ทุกสายงาน ({projectTasks.length})
                    </button>
                    {allWorkstreams.filter((ws) => (workstreamCounts.get(ws.key) || 0) > 0).map(
                        (ws) => {
                            const active = selectedWorkstream === ws.key;
                            const count = workstreamCounts.get(ws.key) || 0;
                            return (
                                <button
                                    key={ws.key}
                                    type="button"
                                    onClick={() => setSelectedWorkstream(ws.key)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                                        active
                                            ? 'bg-pink-100/90 border-pink-200 text-rose-950'
                                            : 'bg-white border-pink-100 text-slate-600 hover:bg-rose-50/50'
                                    }`}
                                >
                                    <span className={`w-1.5 h-1.5 rounded-full ${ws.dotClass}`} />
                                    <span>{ws.shortLabel}</span>
                                    <span className="text-[10px] text-slate-400 tabular-nums">{count}</span>
                                </button>
                            );
                        }
                    )}
                </div>

                <div className="inline-flex items-center p-0.5 rounded-xl border border-pink-100/90 bg-white shrink-0">
                    {(
                        [
                            { key: 'LIST', label: 'รายการเฟส', icon: List },
                            { key: 'PIPELINE', label: 'Pipeline Board', icon: Columns3 },
                        ] as const
                    ).map((mode) => {
                        const Icon = mode.icon;
                        const active = viewMode === mode.key;
                        return (
                            <button
                                key={mode.key}
                                type="button"
                                onClick={() => setViewMode(mode.key)}
                                className={`relative px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 ${
                                    active ? 'text-rose-950' : 'text-slate-500 hover:text-slate-700'
                                }`}
                            >
                                {active && (
                                    <motion.span
                                        layoutId="workspace-phases-view-pill"
                                        transition={PROJECT_CAL_SPRING}
                                        className="absolute inset-0 rounded-lg bg-pink-100/85 border border-pink-200/80"
                                    />
                                )}
                                <Icon className="relative z-10 w-3.5 h-3.5" />
                                <span className="relative z-10">{mode.label}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Add Phase Form */}
            <form
                onSubmit={handleCreatePhase}
                className="p-3 rounded-2xl border border-pink-100/90 bg-rose-50/35 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
            >
                <input
                    type="text"
                    value={phaseName}
                    onChange={(e) => setPhaseName(e.target.value)}
                    placeholder="ชื่อเฟสใหม่ เช่น 03. Mobile QA & Payment Test"
                    className="sm:col-span-6 px-3 py-1.5 min-h-[38px] rounded-xl border border-pink-200/80 bg-white text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-violet-400 outline-none"
                />
                <div className="sm:col-span-4">
                    <PastelDateTrigger
                        value={phaseTargetDate}
                        onChange={setPhaseTargetDate}
                        placeholder="กำหนดจบเฟส (ถ้ามี)"
                        title="กำหนดเป้าหมายจบเฟส"
                    />
                </div>
                <button
                    type="submit"
                    disabled={isCreating || !phaseName.trim()}
                    className="sm:col-span-2 min-h-[38px] px-3 py-1.5 rounded-xl bg-pink-500 hover:bg-pink-600 text-white text-xs font-semibold flex items-center justify-center gap-1 transition-colors disabled:opacity-45"
                >
                    <Plus className="w-3.5 h-3.5" />
                    เพิ่มเฟส
                </button>
            </form>

            {/* 4-State Handling */}
            {isLoading ? (
                <div className="space-y-2.5">
                    {[1, 2].map((n) => (
                        <div
                            key={n}
                            className="h-24 rounded-2xl border border-pink-100 bg-rose-50/30 animate-pulse"
                        />
                    ))}
                </div>
            ) : error ? (
                <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50/70 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-rose-800">
                        <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                        <span>{error}</span>
                    </div>
                    <button
                        type="button"
                        onClick={onRetry}
                        className="px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-100 flex items-center gap-1"
                    >
                        <RefreshCw className="w-3.5 h-3.5" />
                        ลองใหม่
                    </button>
                </div>
            ) : phases.length === 0 && tasksByPhase.ungrouped.length === 0 ? (
                <WorkspacePhasesEmptyState
                    projectCategory={projectCategory}
                    applyingPackKey={applyingPackKey}
                    isMissingEnterpriseTables={isMissingEnterpriseTables}
                    onApplyPack={handleApplyPhasePack}
                    onQuickCreateTask={() => onQuickCreateTaskInPhase(null)}
                />
            ) : viewMode === 'PIPELINE' ? (
                <WorkspacePipelineBoard
                    phases={phases}
                    groupedTasks={tasksByPhase.grouped}
                    ungroupedTasks={tasksByPhase.ungrouped}
                    allProjectTasks={projectTasks}
                    onQuickCreateTaskInPhase={onQuickCreateTaskInPhase}
                    onSelectTask={onSelectTask}
                    onToggleTaskDone={onToggleTaskDone}
                    onShiftTaskAfterPredecessor={onShiftTaskAfterPredecessor}
                />
            ) : (
                <div className="space-y-3">
                    {phases.map((phase) => {
                        const phaseTasks = tasksByPhase.grouped.get(phase.id) || [];
                        const doneCount = phaseTasks.filter((t) =>
                            isTaskCompleted(t.status as string)
                        ).length;
                        return (
                            <div
                                key={phase.id}
                                className="p-3.5 rounded-2xl border border-pink-100/90 bg-rose-50/20 space-y-2.5"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <h4 className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                                                {phase.name}
                                            </h4>
                                            <span className="text-[11px] font-semibold text-slate-500 tabular-nums shrink-0">
                                                ({doneCount}/{phaseTasks.length})
                                            </span>
                                        </div>
                                        {phase.targetDate && (
                                            <p className="text-[11px] text-slate-400 tabular-nums">
                                                เป้าหมาย: {formatDisplayDate(phase.targetDate)}
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <FilterDropdown
                                            label="สถานะเฟส"
                                            value={phase.status}
                                            onChange={(val) =>
                                                onUpdatePhaseStatus(
                                                    phase.id,
                                                    val as ProjectPhaseStatus
                                                )
                                            }
                                            options={PHASE_STATUS_OPTIONS}
                                            showAllOption={false}
                                            clearable={false}
                                            searchable={false}
                                            usePortal
                                            portalZIndexClass="z-[75]"
                                            size="sm"
                                            accent="pastel"
                                            panelWidthClass="w-48"
                                            buttonClassName="min-w-[136px]"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => onQuickCreateTaskInPhase(phase.id)}
                                            className="min-h-[34px] px-2.5 py-1.5 rounded-xl border border-pink-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold flex items-center gap-1 transition-colors"
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                            เพิ่มงาน
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => onDeletePhase(phase.id)}
                                            aria-label={`ลบเฟส ${phase.name}`}
                                            className="p-2 text-slate-400 hover:text-rose-600 rounded-xl hover:bg-rose-50 transition-colors"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>

                                {phaseTasks.length > 0 ? (
                                    <div className="space-y-1.5">
                                        {phaseTasks.map(renderTaskRow)}
                                    </div>
                                ) : (
                                    <p className="text-[11px] text-slate-400 py-1">
                                        ยังไม่มีงานในเฟสนี้ กด &ldquo;+ เพิ่มงาน&rdquo; เพื่อผูกเข้าเฟส
                                    </p>
                                )}
                            </div>
                        );
                    })}

                    {/* Ungrouped tasks */}
                    {tasksByPhase.ungrouped.length > 0 && (
                        <div className="p-3.5 rounded-2xl border border-pink-100/90 bg-white space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-slate-400" />
                                    <h4 className="text-xs font-bold text-slate-700">
                                        งานที่ยังไม่จัดเข้าเฟส ({tasksByPhase.ungrouped.length})
                                    </h4>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => onQuickCreateTaskInPhase(null)}
                                    className="px-2.5 py-1 rounded-xl border border-pink-200 bg-rose-50/50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center gap-1 transition-colors"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    เพิ่มงาน
                                </button>
                            </div>
                            <div className="space-y-1.5">
                                {tasksByPhase.ungrouped.map(renderTaskRow)}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export const computeShiftedTaskDates = (
    task: Task,
    predecessor: Task
): { startDate: Date; endDate: Date } => {
    const duration = Math.max(
        0,
        differenceInCalendarDays(
            new Date(task.endDate || task.startDate),
            new Date(task.startDate || task.endDate)
        )
    );
    const predEnd = new Date(predecessor.endDate || predecessor.startDate);
    const newStart = addDays(predEnd, 1);
    const newEnd = addDays(newStart, duration);
    // Normalize midnight local time
    const sStr = format(newStart, 'yyyy-MM-dd');
    const eStr = format(newEnd, 'yyyy-MM-dd');
    return {
        startDate: new Date(`${sStr}T00:00:00`),
        endDate: new Date(`${eStr}T00:00:00`),
    };
};

export default WorkspacePhasesTab;
