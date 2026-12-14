import React, { useRef } from 'react';
import { format, isSameDay } from 'date-fns';
import { th } from 'date-fns/locale';
import { CalendarDays, Plus, CheckCircle2 } from 'lucide-react';
import { Task, User, MasterOption } from '../../../types';
import { Project } from '../../../types/project';
import { getProjectColorPreset } from '../../../constants/projectConstants';
import { isTaskCompleted } from '../../../constants';
import BaseModal from '../../ui/BaseModal';

interface ProjectDayTasksModalProps {
    isOpen: boolean;
    date: Date | null;
    tasks: Task[];
    projectById: Map<string, Project>;
    users: User[];
    masterOptions: MasterOption[];
    onClose: () => void;
    onSelectTask: (task: Task) => void;
    onAddTaskOnDate: (date: Date) => void;
    onTaskContextMenu?: (e: React.MouseEvent, task: Task, date: Date) => void;
}

export const ProjectDayTasksModal: React.FC<ProjectDayTasksModalProps> = ({
    isOpen,
    date,
    tasks,
    projectById,
    users,
    masterOptions,
    onClose,
    onSelectTask,
    onAddTaskOnDate,
    onTaskContextMenu,
}) => {
    const lastDateRef = useRef<Date | null>(date);
    if (date) {
        lastDateRef.current = date;
    }
    const displayDate = date ?? lastDateRef.current;
    if (!displayDate) return null;

    const buddhistYear = displayDate.getFullYear() + 543;
    const formattedTitle = `${format(displayDate, 'EEEE d MMMM', { locale: th })} ${buddhistYear}`;

    return (
        <BaseModal
            isOpen={isOpen && Boolean(date)}
            onClose={onClose}
            title={formattedTitle}
            subtitle={`${tasks.length} ขั้นตอนงานในวันนี้`}
            headerIcon={
                <div className="w-8 h-8 rounded-xl bg-white/90 border border-pink-200/80 text-rose-500 flex items-center justify-center shadow-2xs">
                    <CalendarDays className="w-4 h-4" />
                </div>
            }
            headerActions={
                <button
                    type="button"
                    onClick={() => {
                        onClose();
                        onAddTaskOnDate(displayDate);
                    }}
                    className="h-[34px] px-3 rounded-xl bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 hover:from-rose-300/90 hover:to-violet-300/90 text-rose-950 border border-rose-300/75 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap"
                >
                    <Plus className="w-3.5 h-3.5" />
                    <span>เพิ่มงานวันนี้</span>
                </button>
            }
            size="lg"
        >
            {tasks.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                    <p className="text-xs font-medium text-slate-500">ยังไม่มีขั้นตอนงานในวันนี้</p>
                    <button
                        type="button"
                        onClick={() => {
                            onClose();
                            onAddTaskOnDate(displayDate);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 hover:from-rose-300/90 hover:to-violet-300/90 text-rose-950 border border-rose-300/75 text-xs font-bold"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        เพิ่มขั้นตอนงาน
                    </button>
                </div>
            ) : (
                <div className="space-y-2">
                    {tasks.map((task) => {
                        const project = task.projectId ? projectById.get(task.projectId) : undefined;
                        const preset = getProjectColorPreset(project?.color);
                        const completed = isTaskCompleted(task.status as string);

                        const statusOption = masterOptions.find(
                            (opt) => (opt.type === 'TASK_STATUS' || opt.type === 'STATUS') && opt.key === task.status
                        );
                        const statusLabel = statusOption
                            ? statusOption.label.replace(/^\d+\s*/, '')
                            : String(task.status || 'TODO');

                        const tStart = new Date(task.startDate || task.endDate);
                        const tEnd = new Date(task.endDate || task.startDate);
                        const dateSpan = isSameDay(tStart, tEnd)
                            ? format(tStart, 'd MMM', { locale: th })
                            : `${format(tStart, 'd MMM', { locale: th })} – ${format(tEnd, 'd MMM', { locale: th })}`;

                        const assignees = (task.assigneeIds || [])
                            .map((id) => users.find((u) => u.id === id))
                            .filter((u): u is User => Boolean(u));

                        return (
                            <div
                                key={task.id}
                                onClick={() => {
                                    onClose();
                                    onSelectTask(task);
                                }}
                                onContextMenu={(e) => {
                                    if (!onTaskContextMenu) return;
                                    e.preventDefault();
                                    onTaskContextMenu(e, task, displayDate);
                                }}
                                className="p-3 rounded-xl border border-pink-100/90 bg-white hover:border-pink-300 hover:bg-rose-50/25 cursor-pointer transition-colors space-y-1.5"
                            >
                                <div className="flex items-center justify-between gap-2 min-w-0">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                        {completed ? (
                                            <CheckCircle2 className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                                        ) : (
                                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${preset.swatchBg}`} />
                                        )}
                                        <span className="text-[11px] font-semibold text-slate-500 truncate">
                                            {project
                                                ? `${project.code ? `${project.code} · ` : ''}${project.name}`
                                                : 'โปรเจกต์ทั่วไป'}
                                        </span>
                                    </div>
                                    <span className="text-[11px] font-semibold text-slate-600 shrink-0">
                                        {statusLabel}
                                    </span>
                                </div>

                                <h4
                                    className={`text-sm font-bold text-slate-900 leading-snug ${
                                        completed ? 'line-through opacity-70' : ''
                                    }`}
                                >
                                    {task.title}
                                </h4>

                                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
                                    <span>{dateSpan}</span>
                                    {assignees.length > 0 && (
                                        <span className="truncate max-w-[180px]">
                                            {assignees.map((u) => u.name).join(', ')}
                                        </span>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </BaseModal>
    );
};

export default ProjectDayTasksModal;
