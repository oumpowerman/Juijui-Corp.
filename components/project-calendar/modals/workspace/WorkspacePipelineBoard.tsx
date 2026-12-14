import React from 'react';
import {
    AlertCircle,
    ArrowRight,
    Check,
    CheckSquare,
    Clapperboard,
    Diamond,
    Plus,
} from 'lucide-react';
import { differenceInCalendarDays } from 'date-fns';
import { ProjectWorkstream, Task } from '../../../../types';
import { ProjectPhase } from '../../../../types/project';
import { PROJECT_PHASE_STATUS_META } from '../../../../constants/projectConstants';
import { useProjectCatalog } from '../../../../hooks/useProjectCatalog';
import { isTaskCompleted } from '../../../../constants';
import {
    findTaskDependencyConflict,
    getTaskChecklistStats,
} from '../../../../utils/projectPortfolioUtils';
import { formatDisplayDate } from '../../../ui/DatePickerModal';

interface WorkspacePipelineBoardProps {
    phases: ProjectPhase[];
    groupedTasks: Map<string, Task[]>;
    ungroupedTasks: Task[];
    allProjectTasks: Task[];
    onQuickCreateTaskInPhase: (phaseId: string | null) => void;
    onSelectTask: (task: Task) => void;
    onToggleTaskDone?: (task: Task) => Promise<void> | void;
    onShiftTaskAfterPredecessor: (task: Task, predecessor: Task) => Promise<void>;
}

const resolveWorkstream = (task: Task): ProjectWorkstream =>
    task.workstream || (task.type === 'CONTENT' ? 'CONTENT_ADS' : 'GENERAL');

export const WorkspacePipelineBoard: React.FC<WorkspacePipelineBoardProps> = ({
    phases,
    groupedTasks,
    ungroupedTasks,
    allProjectTasks,
    onQuickCreateTaskInPhase,
    onSelectTask,
    onToggleTaskDone,
    onShiftTaskAfterPredecessor,
}) => {
    const { resolveWorkstreamMeta } = useProjectCatalog();

    const renderCard = (task: Task) => {
        const done = isTaskCompleted(task.status as string);
        const isContent = task.type === 'CONTENT';
        const wsMeta = resolveWorkstreamMeta(resolveWorkstream(task));
        const checklist = getTaskChecklistStats(task);
        const conflict = findTaskDependencyConflict(task, allProjectTasks);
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
                className="p-2.5 rounded-xl border border-pink-100/90 bg-white hover:border-pink-200 hover:bg-rose-50/25 transition-colors space-y-2"
            >
                {/* Meta row: Workstream + Content/Milestone */}
                <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="inline-flex items-center gap-1 min-w-0 font-semibold">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${wsMeta.dotClass}`} />
                        <span className={`truncate ${wsMeta.textClass}`}>{wsMeta.shortLabel}</span>
                        {isContent && (
                            <span className="inline-flex items-center gap-0.5 text-violet-600 shrink-0">
                                · <Clapperboard className="w-2.5 h-2.5" /> Content
                            </span>
                        )}
                        {task.isMilestone && (
                            <span className="inline-flex items-center gap-0.5 text-amber-700 shrink-0">
                                · <Diamond className="w-2.5 h-2.5 fill-amber-200" /> Milestone
                            </span>
                        )}
                    </span>
                    <span className="text-slate-400 tabular-nums shrink-0">
                        {formatDisplayDate(task.startDate)} · {durDays}ว.
                    </span>
                </div>

                {/* Title + Quick Toggle */}
                <div className="flex items-start gap-2">
                    {!isContent && onToggleTaskDone ? (
                        <button
                            type="button"
                            onClick={() => onToggleTaskDone(task)}
                            aria-label={done ? 'ยกเลิกสถานะเสร็จ' : 'ทำเครื่องหมายเสร็จสิ้น'}
                            className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                done
                                    ? 'bg-emerald-500 border-emerald-500 text-white'
                                    : 'bg-white border-pink-300 text-transparent hover:border-violet-400'
                            }`}
                        >
                            <Check className="w-2.5 h-2.5" />
                        </button>
                    ) : (
                        <span
                            className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                                done ? 'bg-emerald-400' : 'bg-violet-400'
                            }`}
                        />
                    )}
                    <button
                        type="button"
                        onClick={() => onSelectTask(task)}
                        className={`flex-1 min-w-0 text-left text-xs font-semibold leading-snug line-clamp-2 ${
                            done ? 'line-through text-slate-400' : 'text-slate-800 hover:text-violet-700'
                        }`}
                    >
                        {task.title}
                    </button>
                </div>

                {/* QA / Sub-Checklist Mini Progress */}
                {checklist.total > 0 && (
                    <div className="space-y-1 pt-0.5">
                        <div className="flex items-center justify-between text-[10px] text-slate-500 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                                <CheckSquare className="w-2.5 h-2.5 text-violet-500" />
                                เช็กลิสต์
                            </span>
                            <span className="font-semibold text-slate-700">
                                {checklist.done}/{checklist.total} ({checklist.percent}%)
                            </span>
                        </div>
                        <div className="h-1 w-full rounded-full bg-rose-100/75 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-gradient-to-r from-violet-400 to-rose-400"
                                style={{ width: `${checklist.percent}%` }}
                            />
                        </div>
                    </div>
                )}

                {/* Dependency Conflict Mini Bar */}
                {conflict && (
                    <div className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-rose-50 border border-rose-200/80 text-[10px] text-rose-800">
                        <span className="flex items-center gap-1 min-w-0 truncate">
                            <AlertCircle className="w-3 h-3 text-rose-500 shrink-0" />
                            <span className="truncate">เหลื่อม {conflict.overlapDays} วัน</span>
                        </span>
                        <button
                            type="button"
                            onClick={() => onShiftTaskAfterPredecessor(task, conflict.predecessor)}
                            className="px-1.5 py-0.5 rounded bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 font-semibold inline-flex items-center gap-0.5 shrink-0"
                        >
                            เลื่อนต่อ
                            <ArrowRight className="w-2.5 h-2.5" />
                        </button>
                    </div>
                )}
            </div>
        );
    };

    const columns: Array<{
        id: string;
        phaseId: string | null;
        title: string;
        subtitle?: string;
        dotClass: string;
        tasks: Task[];
    }> = phases.map((phase) => {
        const meta = PROJECT_PHASE_STATUS_META[phase.status];
        return {
            id: phase.id,
            phaseId: phase.id,
            title: phase.name,
            subtitle: phase.targetDate ? `เป้า ${formatDisplayDate(phase.targetDate)}` : meta.label,
            dotClass: meta.dotClass,
            tasks: groupedTasks.get(phase.id) || [],
        };
    });

    if (ungroupedTasks.length > 0) {
        columns.push({
            id: '__ungrouped__',
            phaseId: null,
            title: 'ยังไม่จัดเฟส',
            subtitle: 'งานอิสระในโปรเจกต์',
            dotClass: 'bg-slate-400',
            tasks: ungroupedTasks,
        });
    }

    return (
        <div className="flex items-stretch gap-3 overflow-x-auto pb-2 ultra-slim-scroll">
            {columns.map((col, idx) => {
                const doneCount = col.tasks.filter((t) => isTaskCompleted(t.status as string)).length;
                const percent =
                    col.tasks.length > 0 ? Math.round((doneCount / col.tasks.length) * 100) : 0;

                return (
                    <div
                        key={col.id}
                        className="w-[264px] sm:w-[282px] shrink-0 rounded-2xl border border-pink-100/90 bg-rose-50/25 flex flex-col overflow-hidden"
                    >
                        {/* Column Header */}
                        <div className="p-3 bg-white/90 border-b border-pink-100/80 space-y-2 shrink-0">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                        <span className={`w-2 h-2 rounded-full shrink-0 ${col.dotClass}`} />
                                        <h4 className="text-xs font-bold text-slate-800 truncate">
                                            {col.title}
                                        </h4>
                                    </div>
                                    <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums truncate">
                                        ขั้นที่ {idx + 1} · {col.subtitle}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => onQuickCreateTaskInPhase(col.phaseId)}
                                    aria-label={`เพิ่มงานใน ${col.title}`}
                                    title="เพิ่มงานในเฟสนี้"
                                    className="w-7 h-7 rounded-lg border border-pink-200/80 bg-rose-50/50 hover:bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 transition-colors"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                </button>
                            </div>

                            <div className="flex items-center gap-2">
                                <div className="flex-1 h-1.5 rounded-full bg-rose-100/75 overflow-hidden">
                                    <div
                                        className="h-full rounded-full bg-gradient-to-r from-pink-400 to-violet-400 transition-[width] duration-200"
                                        style={{ width: `${percent}%` }}
                                    />
                                </div>
                                <span className="text-[10px] font-semibold text-slate-500 tabular-nums shrink-0">
                                    {doneCount}/{col.tasks.length}
                                </span>
                            </div>
                        </div>

                        {/* Column Cards */}
                        <div className="p-2.5 space-y-2 flex-1 max-h-[380px] overflow-y-auto ultra-slim-scroll">
                            {col.tasks.length > 0 ? (
                                col.tasks.map(renderCard)
                            ) : (
                                <div className="py-8 text-center text-[11px] text-slate-400 border border-dashed border-pink-200/70 rounded-xl bg-white/60">
                                    ยังไม่มีงานในเฟสนี้
                                </div>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

export default WorkspacePipelineBoard;
