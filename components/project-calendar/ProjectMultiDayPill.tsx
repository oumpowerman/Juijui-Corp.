import React, { memo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { format, isSameDay } from 'date-fns';
import { th } from 'date-fns/locale';
import {
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    CalendarDays,
    Diamond,
    AlertTriangle,
    Clapperboard,
    CheckSquare,
} from 'lucide-react';
import { Task, User, MasterOption } from '../../types';
import { Project } from '../../types/project';
import { getProjectColorPreset } from '../../constants/projectConstants';
import { useProjectCatalog } from '../../hooks/useProjectCatalog';
import { getTaskChecklistStats } from '../../utils/projectPortfolioUtils';
import { isTaskCompleted } from '../../constants';
import { PROJECT_CAL_EASE } from './motion/projectCalendarMotion';

export interface ProjectTimelineSegment {
    task: Task;
    startCol: number;
    endCol: number;
    span: number;
    slotIndex: number;
    isRealStart: boolean;
    isRealEnd: boolean;
    continuesFromPrev: boolean;
    continuesToNext: boolean;
}

interface ProjectMultiDayPillProps {
    segment: ProjectTimelineSegment;
    project?: Project;
    users: User[];
    masterOptions: MasterOption[];
    isExpanded: boolean;
    isFirstWeek: boolean;
    hasDependencyConflict?: boolean;
    onDragStart: (e: React.DragEvent, taskId: string) => void;
    onClick: (task: Task) => void;
    onContextMenu?: (e: React.MouseEvent, task: Task) => void;
}

const ProjectMultiDayPill: React.FC<ProjectMultiDayPillProps> = ({
    segment,
    project,
    users,
    masterOptions,
    isExpanded,
    isFirstWeek,
    hasDependencyConflict = false,
    onDragStart,
    onClick,
    onContextMenu,
}) => {
    const { resolveWorkstreamMeta } = useProjectCatalog();
    const [isHovered, setIsHovered] = useState(false);

    const { task, isRealStart, isRealEnd, continuesFromPrev, continuesToNext } = segment;
    const preset = getProjectColorPreset(project?.color);
    const completed = isTaskCompleted(task.status as string);
    const isContent = task.type === 'CONTENT';
    const wsKey = task.workstream || (isContent ? 'CONTENT_ADS' : 'GENERAL');
    const wsMeta = resolveWorkstreamMeta(wsKey);
    const checklist = getTaskChecklistStats(task);

    const statusOption = masterOptions.find(
        (opt) => (opt.type === 'TASK_STATUS' || opt.type === 'STATUS') && opt.key === task.status
    );
    const statusLabel = statusOption
        ? statusOption.label.replace(/^\d+\s*/, '')
        : String(task.status || 'TODO');

    const assignees = (task.assigneeIds || [])
        .map((uid) => users.find((u) => u.id === uid))
        .filter((u): u is User => Boolean(u));
    const primaryAssignee = assignees[0];

    const startDate = new Date(task.startDate || task.endDate);
    const endDate = new Date(task.endDate || task.startDate);
    const dateRangeText = isSameDay(startDate, endDate)
        ? format(startDate, 'd MMM', { locale: th })
        : `${format(startDate, 'd MMM', { locale: th })} – ${format(endDate, 'd MMM', { locale: th })}`;

    const roundedClass = `${isRealStart ? 'rounded-l-lg' : 'rounded-l-none border-l-0'} ${
        isRealEnd ? 'rounded-r-lg' : 'rounded-r-none border-r-0'
    }`;

    return (
        <div
            className="relative h-full w-full px-0.5"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
        >
            {/* Keep HTML5 draggable on a plain div so native drag ghosts never distort */}
            <div
                draggable
                onDragStart={(e) => {
                    e.stopPropagation();
                    setIsHovered(false);
                    onDragStart(e, task.id);
                }}
                onClick={(e) => {
                    e.stopPropagation();
                    onClick(task);
                }}
                onContextMenu={(e) => {
                    if (!onContextMenu) return;
                    e.preventDefault();
                    e.stopPropagation();
                    setIsHovered(false);
                    onContextMenu(e, task);
                }}
                className={`h-full w-full flex items-center gap-1.5 px-1.5 border cursor-pointer select-none transition-colors ${roundedClass} ${
                    completed
                        ? 'bg-slate-50/90 border-slate-200/80 text-slate-400 hover:bg-slate-100/80'
                        : `${preset.barBg} ${preset.barHoverBg} ${preset.barBorder} ${preset.barText}`
                }`}
            >
                {continuesFromPrev && (
                    <ChevronLeft className="w-3 h-3 shrink-0 opacity-55 -ml-0.5" aria-hidden="true" />
                )}

                {completed ? (
                    <CheckCircle2 className="w-3 h-3 shrink-0 text-teal-500" aria-hidden="true" />
                ) : task.isMilestone ? (
                    <Diamond
                        className="w-3 h-3 shrink-0 text-amber-600 fill-amber-200"
                        aria-label="Milestone"
                    />
                ) : isContent ? (
                    <Clapperboard
                        className="w-3 h-3 shrink-0 text-violet-600"
                        aria-label="Content & Ads"
                    />
                ) : (
                    <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            wsKey !== 'GENERAL' ? wsMeta.dotClass : preset.swatchBg
                        }`}
                        aria-hidden="true"
                    />
                )}

                {hasDependencyConflict && !completed && (
                    <span
                        title="มีงานก่อนหน้าที่ยังไม่เสร็จ"
                        className="inline-flex shrink-0"
                    >
                        <AlertTriangle className="w-3 h-3 text-rose-600" />
                    </span>
                )}

                {project?.code && (isRealStart || segment.span >= 2) && (
                    <span
                        className={`hidden sm:inline text-[10px] font-mono font-semibold shrink-0 tabular-nums ${
                            completed ? 'text-slate-400' : 'opacity-70'
                        }`}
                    >
                        {project.code}
                    </span>
                )}

                <span
                    className={`min-w-0 flex-1 truncate font-semibold ${
                        isExpanded ? 'text-xs' : 'text-[11px]'
                    } ${completed ? 'line-through opacity-75' : ''}`}
                >
                    {task.title}
                </span>

                {checklist.total > 0 && (isRealEnd || segment.span >= 2) && (
                    <span
                        className="hidden md:inline-flex items-center gap-0.5 text-[10px] font-semibold opacity-75 tabular-nums shrink-0"
                        title={`เช็กลิสต์ย่อย ${checklist.done}/${checklist.total}`}
                    >
                        <CheckSquare className="w-2.5 h-2.5" />
                        {checklist.done}/{checklist.total}
                    </span>
                )}

                {primaryAssignee && (
                    <span
                        className="hidden sm:inline-flex items-center shrink-0"
                        title={assignees.map((u) => u.name).join(', ')}
                    >
                        {primaryAssignee.avatarUrl ? (
                            <img
                                src={primaryAssignee.avatarUrl}
                                alt={primaryAssignee.name}
                                referrerPolicy="no-referrer"
                                className="w-4 h-4 rounded-full object-cover ring-1 ring-white"
                            />
                        ) : (
                            <span className="w-4 h-4 rounded-full bg-white/90 text-[9px] font-bold text-slate-700 flex items-center justify-center border border-pink-200/70">
                                {(primaryAssignee.name || '?').slice(0, 1).toUpperCase()}
                            </span>
                        )}
                    </span>
                )}

                {continuesToNext && (
                    <ChevronRight className="w-3 h-3 shrink-0 opacity-55 -mr-0.5" aria-hidden="true" />
                )}
            </div>

            {/* Smooth Animated Hover Detail Tooltip (Desktop Only) */}
            <AnimatePresence>
                {isHovered && (
                    <motion.div
                        key="pill-tooltip"
                        initial={{ opacity: 0, y: isFirstWeek ? -4 : 4, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: isFirstWeek ? -3 : 3, scale: 0.97 }}
                        transition={{ duration: 0.14, ease: PROJECT_CAL_EASE }}
                        className={`hidden lg:block pointer-events-none absolute left-1 z-70 w-64 p-2.5 rounded-xl bg-white/95 backdrop-blur-md text-slate-800 shadow-lg border border-pink-200/90 ${
                            isFirstWeek ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                        }`}
                    >
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mb-1 min-w-0">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${preset.swatchBg}`} />
                            <span className="truncate font-semibold">
                                {project
                                    ? `${project.code ? `[${project.code}] ` : ''}${project.name}`
                                    : 'ไม่ระบุโปรเจกต์'}
                            </span>
                        </div>
                        <p className="text-xs font-bold text-slate-900 leading-snug line-clamp-2">
                            {task.title}
                        </p>
                        <div className="mt-1.5 pt-1.5 border-t border-pink-100 flex items-center justify-between gap-2 text-[11px] text-slate-600 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                                <CalendarDays className="w-3 h-3 text-rose-400" />
                                {dateRangeText}
                            </span>
                            <span className="font-semibold text-violet-700 truncate">
                                {statusLabel}
                            </span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${wsMeta.dotClass}`} />
                            <span className={wsMeta.textClass}>{wsMeta.shortLabel}</span>
                            {isContent && <span className="text-violet-600">· Content/Ads</span>}
                            {checklist.total > 0 && (
                                <span className="text-slate-600 tabular-nums">
                                    · เช็กลิสต์ {checklist.done}/{checklist.total} ({checklist.percent}%)
                                </span>
                            )}
                        </div>
                        {assignees.length > 0 && (
                            <p className="mt-1 text-[10px] text-slate-500 truncate">
                                ผู้รับผิดชอบ: {assignees.map((u) => u.name).join(', ')}
                            </p>
                        )}
                        {(task.isMilestone || hasDependencyConflict) && (
                            <div className="mt-1 flex items-center gap-2 text-[10px] font-semibold">
                                {task.isMilestone && (
                                    <span className="text-amber-700 inline-flex items-center gap-1">
                                        <Diamond className="w-2.5 h-2.5 fill-amber-200" />
                                        Milestone
                                    </span>
                                )}
                                {hasDependencyConflict && (
                                    <span className="text-rose-600 inline-flex items-center gap-1">
                                        <AlertTriangle className="w-2.5 h-2.5" />
                                        ติดงานรอก่อนหน้า
                                    </span>
                                )}
                            </div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default memo(ProjectMultiDayPill);
