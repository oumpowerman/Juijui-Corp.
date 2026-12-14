import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { format, isToday, isSameDay } from 'date-fns';
import { th } from 'date-fns/locale';
import {
    FolderKanban,
    Plus,
    AlertTriangle,
    RotateCcw,
    CheckCircle2,
    FilterX,
} from 'lucide-react';
import { Task, CalendarHighlight, MasterOption, User } from '../../types';
import { Project } from '../../types/project';
import { PROJECT_WEEKDAYS, getProjectColorPreset } from '../../constants/projectConstants';
import { isTaskCompleted } from '../../constants';
import { ProjectCalendarViewType } from './hooks/useProjectCalendar';
import ProjectWeekRow from './ProjectWeekRow';
import {
    CalendarNavDirection,
    PROJECT_CAL_COLLAPSE_SPRING,
    PROJECT_CAL_EASE,
    periodViewportVariants,
    TACTILE_TAP,
} from './motion/projectCalendarMotion';

interface ProjectCalendarGridProps {
    calendarViewType: ProjectCalendarViewType;
    navDirection: CalendarNavDirection;
    periodKey: string;
    weeks: Date[][];
    currentDate: Date;
    tasks: Task[];
    projectById: Map<string, Project>;
    users: User[];
    masterOptions: MasterOption[];
    highlights: CalendarHighlight[];
    isExpanded: boolean;
    isLoading: boolean;
    projectsTotalCount: number;
    hasActiveFilters: boolean;
    isSecondaryBarOpen: boolean;
    error: string | null;
    isMissingTable: boolean;
    dragOverDate: Date | null;
    getTasksForDay: (day: Date) => Task[];
    onDayClick: (day: Date, dayTasks: Task[]) => void;
    onQuickAddOnDay: (day: Date) => void;
    onDragOver: (e: React.DragEvent, day: Date) => void;
    onDragLeave: () => void;
    onDrop: (e: React.DragEvent, day: Date) => void;
    onTaskDragStart: (e: React.DragEvent, taskId: string) => void;
    onTaskClick: (task: Task) => void;
    onTaskContextMenu?: (e: React.MouseEvent, task: Task, date: Date) => void;
    onRetry: () => void;
    onResetFilters: () => void;
    onCreateProject: () => void;
}

export const ProjectCalendarGrid: React.FC<ProjectCalendarGridProps> = ({
    calendarViewType,
    navDirection,
    periodKey,
    weeks,
    currentDate,
    tasks,
    projectById,
    users,
    masterOptions,
    highlights,
    isExpanded,
    isLoading,
    projectsTotalCount,
    hasActiveFilters,
    isSecondaryBarOpen,
    error,
    isMissingTable,
    dragOverDate,
    getTasksForDay,
    onDayClick,
    onQuickAddOnDay,
    onDragOver,
    onDragLeave,
    onDrop,
    onTaskDragStart,
    onTaskClick,
    onTaskContextMenu,
    onRetry,
    onResetFilters,
    onCreateProject,
}) => {
    const showNoProjectsBanner =
        !error && !isLoading && projectsTotalCount === 0 && !hasActiveFilters && tasks.length === 0;
    const showEmptyPeriodBanner = !error && !showNoProjectsBanner && tasks.length === 0;

    // 1. Loading State (Layout-matched calendar skeleton)
    if (isLoading && projectsTotalCount === 0 && tasks.length === 0) {
        return (
            <div className="flex-1 min-h-0 flex flex-col bg-white overflow-hidden">
                <div className="grid grid-cols-7 border-b border-pink-100/90 bg-gradient-to-r from-rose-50/75 via-white to-sky-50/75">
                    {PROJECT_WEEKDAYS.map((dayLabel) => (
                        <div
                            key={dayLabel}
                            className="py-2 text-center text-[11px] font-bold text-slate-400"
                        >
                            {dayLabel}
                        </div>
                    ))}
                </div>
                <div className="flex-1 grid grid-rows-5 divide-y divide-pink-100/70">
                    {Array.from({ length: 5 }).map((_, rowIdx) => (
                        <div
                            key={rowIdx}
                            className="grid grid-cols-7 divide-x divide-pink-100/70"
                        >
                            {Array.from({ length: 7 }).map((__, colIdx) => (
                                <div key={colIdx} className="p-2 space-y-2 animate-pulse bg-white">
                                    <div className="w-5 h-5 rounded-md bg-rose-100/70" />
                                    {(rowIdx + colIdx) % 3 === 0 && (
                                        <div className="h-5 w-4/5 rounded-md bg-sky-100/70" />
                                    )}
                                </div>
                            ))}
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
            {/* Inline Non-Destructive Error Banner (Smooth Collapse) */}
            <AnimatePresence initial={false}>
                {error && (
                    <motion.div
                        key="grid-error-banner"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={PROJECT_CAL_COLLAPSE_SPRING}
                        className="shrink-0 overflow-hidden bg-rose-50 border-b border-rose-200"
                    >
                        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs text-rose-700 min-w-0">
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                <span className="font-medium truncate">
                                    {isMissingTable
                                        ? 'กรุณารัน SQL Migration สร้างตาราง public.projects บน Supabase ก่อนใช้งานจริง'
                                        : error}
                                </span>
                            </div>
                            <motion.button
                                type="button"
                                whileTap={TACTILE_TAP}
                                onClick={onRetry}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-100/60 shrink-0"
                            >
                                <RotateCcw className="w-3 h-3" />
                                ลองใหม่
                            </motion.button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Slim Zero-Project Prompt Strip (Smooth Collapse) */}
            <AnimatePresence initial={false}>
                {showNoProjectsBanner && (
                    <motion.div
                        key="grid-no-projects-banner"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={PROJECT_CAL_COLLAPSE_SPRING}
                        className="shrink-0 overflow-hidden bg-gradient-to-r from-rose-50/85 via-sky-50/65 to-violet-50/85 border-b border-pink-100/90"
                    >
                        <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="w-6 h-6 rounded-lg bg-white/95 border border-pink-200/80 text-rose-500 flex items-center justify-center shrink-0">
                                    <FolderKanban className="w-3.5 h-3.5" />
                                </span>
                                <span className="text-slate-700 font-medium truncate">
                                    เริ่มวางแผนโปรเจกต์แรก (Merchandise, Packaging, Event) แล้วลงขั้นตอนงานบนปฏิทินได้เลย
                                </span>
                            </div>
                            <motion.button
                                type="button"
                                whileTap={TACTILE_TAP}
                                onClick={onCreateProject}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 hover:from-rose-300/90 hover:to-violet-300/90 text-rose-950 border border-rose-300/75 text-xs font-bold shadow-2xs shrink-0"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                สร้างโปรเจกต์ใหม่
                            </motion.button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Helpful Empty Filter / Period Banner (Smooth Collapse) */}
            <AnimatePresence initial={false}>
                {showEmptyPeriodBanner && (
                    <motion.div
                        key="grid-empty-period-banner"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={PROJECT_CAL_COLLAPSE_SPRING}
                        className="shrink-0 overflow-hidden bg-gradient-to-r from-rose-50/60 via-white to-sky-50/60 border-b border-pink-100/80"
                    >
                        <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="text-slate-600 font-medium">
                                {hasActiveFilters
                                    ? 'ไม่พบขั้นตอนงานที่ตรงกับตัวกรองในช่วงเวลานี้'
                                    : 'ยังไม่มีขั้นตอนงานโปรเจกต์ในช่วงเวลานี้ — คลิกที่วันที่ใดก็ได้เพื่อเพิ่มงาน'}
                            </span>
                            {hasActiveFilters && !isSecondaryBarOpen && (
                                <motion.button
                                    type="button"
                                    whileTap={TACTILE_TAP}
                                    onClick={onResetFilters}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-pink-200/80 font-semibold text-slate-700 hover:bg-rose-50/60"
                                >
                                    <FilterX className="w-3.5 h-3.5" />
                                    ล้างตัวกรอง
                                </motion.button>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* MONTH VIEW */}
            {calendarViewType === 'MONTH' ? (
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
                    {/* Sticky Weekday Header */}
                    <div className="shrink-0 grid grid-cols-7 border-b border-pink-100/90 bg-gradient-to-r from-rose-50/75 via-white to-sky-50/75 z-20">
                        {PROJECT_WEEKDAYS.map((dayName, idx) => {
                            const isWeekend = idx === 0 || idx === 6;
                            return (
                                <div
                                    key={dayName}
                                    className={`py-2 text-center text-[11px] font-bold tracking-wide ${
                                        isWeekend ? 'text-rose-400' : 'text-slate-600'
                                    }`}
                                >
                                    {dayName}
                                </div>
                            );
                        })}
                    </div>

                    {/* Scrollable Month Weeks with Directional Period Transition */}
                    <div
                        className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain ultra-slim-scroll bg-white ${
                            isExpanded ? '' : 'pb-20 lg:pb-0'
                        }`}
                    >
                        <AnimatePresence mode="wait" custom={navDirection} initial={false}>
                            <motion.div
                                key={periodKey}
                                custom={navDirection}
                                variants={periodViewportVariants}
                                initial="enter"
                                animate="center"
                                exit="exit"
                            >
                                {weeks.map((weekDays, weekIdx) => (
                                    <ProjectWeekRow
                                        key={weekDays[0].toISOString()}
                                        weekDays={weekDays}
                                        currentDate={currentDate}
                                        tasks={tasks}
                                        projectById={projectById}
                                        users={users}
                                        masterOptions={masterOptions}
                                        highlights={highlights}
                                        isExpanded={isExpanded}
                                        isFirstWeek={weekIdx === 0}
                                        dragOverDate={dragOverDate}
                                        getTasksForDay={getTasksForDay}
                                        onDayClick={onDayClick}
                                        onQuickAddOnDay={onQuickAddOnDay}
                                        onDragOver={onDragOver}
                                        onDragLeave={onDragLeave}
                                        onDrop={onDrop}
                                        onTaskDragStart={onTaskDragStart}
                                        onTaskClick={onTaskClick}
                                        onTaskContextMenu={onTaskContextMenu}
                                    />
                                ))}
                            </motion.div>
                        </AnimatePresence>
                    </div>
                </div>
            ) : (
                /* WEEK VIEW: Responsive 7-column desktop / stacked mobile cards with Directional Slide & Fast Cascade */
                <div
                    className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain ultra-slim-scroll p-3 sm:p-4 bg-white ${
                        isExpanded ? '' : 'pb-24 lg:pb-4'
                    }`}
                >
                    <AnimatePresence mode="wait" custom={navDirection} initial={false}>
                        <motion.div
                            key={periodKey}
                            custom={navDirection}
                            variants={periodViewportVariants}
                            initial="enter"
                            animate="center"
                            exit="exit"
                            className="grid grid-cols-1 md:grid-cols-7 gap-2.5"
                        >
                            {(weeks[0] || []).map((day, idx) => {
                                const dayTasks = getTasksForDay(day);
                                const isTodayDate = isToday(day);
                                const isDragOver = Boolean(
                                    dragOverDate && isSameDay(day, dragOverDate)
                                );

                                return (
                                    <motion.div
                                        key={day.toISOString()}
                                        initial={{ opacity: 0, y: 8 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{
                                            duration: 0.16,
                                            delay: Math.min(idx * 0.018, 0.108),
                                            ease: PROJECT_CAL_EASE,
                                        }}
                                        onDragOver={(e) => onDragOver(e, day)}
                                        onDragLeave={onDragLeave}
                                        onDrop={(e) => onDrop(e, day)}
                                        className={`flex flex-col rounded-2xl border bg-white overflow-hidden min-h-[140px] md:min-h-[420px] ${
                                            isDragOver
                                                ? 'border-pink-300 ring-2 ring-pink-200'
                                                : isTodayDate
                                                  ? 'border-pink-300'
                                                  : 'border-pink-100/90'
                                        }`}
                                    >
                                        {/* Day Column Header */}
                                        <div
                                            className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${
                                                isTodayDate
                                                    ? 'bg-gradient-to-r from-rose-100/80 via-pink-50 to-violet-100/80 border-pink-200/80'
                                                    : 'bg-gradient-to-r from-rose-50/45 to-sky-50/45 border-pink-100/80'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span
                                                    className={`text-xs font-bold tabular-nums ${
                                                        isTodayDate
                                                            ? 'text-rose-900'
                                                            : 'text-slate-700'
                                                    }`}
                                                >
                                                    {PROJECT_WEEKDAYS[idx]}{' '}
                                                    {format(day, 'd MMM', { locale: th })}
                                                </span>
                                                {dayTasks.length > 0 && (
                                                    <span className="text-[11px] text-slate-400 font-semibold tabular-nums">
                                                        · {dayTasks.length}
                                                    </span>
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => onQuickAddOnDay(day)}
                                                aria-label={`เพิ่มขั้นตอนงานวันที่ ${format(day, 'd')}`}
                                                className="min-w-[30px] min-h-[30px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-white transition-colors"
                                            >
                                                <Plus className="w-4 h-4" />
                                            </button>
                                        </div>

                                        {/* Day Tasks List */}
                                        <div className="flex-1 p-2 space-y-1.5 bg-white">
                                            {dayTasks.length === 0 ? (
                                                <p className="text-[11px] text-slate-400 text-center py-6">
                                                    ไม่มีขั้นตอนงาน
                                                </p>
                                            ) : (
                                                dayTasks.map((task) => {
                                                    const project = task.projectId
                                                        ? projectById.get(task.projectId)
                                                        : undefined;
                                                    const preset = getProjectColorPreset(
                                                        project?.color
                                                    );
                                                    const completed = isTaskCompleted(
                                                        task.status as string
                                                    );
                                                    const tStart = new Date(
                                                        task.startDate || task.endDate
                                                    );
                                                    const tEnd = new Date(
                                                        task.endDate || task.startDate
                                                    );
                                                    const spanLabel = isSameDay(tStart, tEnd)
                                                        ? format(tStart, 'd MMM', { locale: th })
                                                        : `${format(tStart, 'd')}–${format(tEnd, 'd MMM', { locale: th })}`;

                                                    return (
                                                        <div
                                                            key={task.id}
                                                            draggable
                                                            onDragStart={(e) =>
                                                                onTaskDragStart(e, task.id)
                                                            }
                                                            onClick={() => onTaskClick(task)}
                                                            onContextMenu={(e) => {
                                                                if (!onTaskContextMenu) return;
                                                                e.preventDefault();
                                                                onTaskContextMenu(e, task, day);
                                                            }}
                                                            className={`p-2 rounded-xl border cursor-pointer transition-colors space-y-1 ${
                                                                completed
                                                                    ? 'bg-slate-50 border-slate-200/80 text-slate-400'
                                                                    : `${preset.barBg} ${preset.barHoverBg} ${preset.barBorder} ${preset.barText}`
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-1.5 min-w-0">
                                                                {completed ? (
                                                                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                                                                ) : (
                                                                    <span
                                                                        className={`w-2 h-2 rounded-full shrink-0 ${preset.swatchBg}`}
                                                                    />
                                                                )}
                                                                <span className="text-[10px] font-semibold opacity-75 truncate">
                                                                    {project
                                                                        ? `${project.code ? `${project.code} · ` : ''}${project.name}`
                                                                        : 'โปรเจกต์ทั่วไป'}
                                                                </span>
                                                            </div>
                                                            <p
                                                                className={`text-xs font-semibold leading-snug line-clamp-2 ${
                                                                    completed
                                                                        ? 'line-through opacity-75'
                                                                        : ''
                                                                }`}
                                                            >
                                                                {task.title}
                                                            </p>
                                                            <div className="text-[10px] opacity-70 tabular-nums">
                                                                {spanLabel}
                                                            </div>
                                                        </div>
                                                    );
                                                })
                                            )}
                                        </div>
                                    </motion.div>
                                );
                            })}
                        </motion.div>
                    </AnimatePresence>
                </div>
            )}
        </div>
    );
};

export default ProjectCalendarGrid;
