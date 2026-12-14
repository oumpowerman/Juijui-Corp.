import React, { memo, useMemo } from 'react';
import {
    format,
    isSameMonth,
    isToday,
    isSameDay,
    startOfDay,
    endOfDay,
    differenceInCalendarDays,
} from 'date-fns';
import { Plus } from 'lucide-react';
import { Task, CalendarHighlight, MasterOption, User } from '../../types';
import { Project } from '../../types/project';
import ProjectMultiDayPill, { ProjectTimelineSegment } from './ProjectMultiDayPill';
import { useIsCalendarDragging } from '../../utils/calendarDragStore';

interface ProjectWeekRowProps {
    weekDays: Date[];
    currentDate: Date;
    tasks: Task[];
    projectById: Map<string, Project>;
    users: User[];
    masterOptions: MasterOption[];
    highlights: CalendarHighlight[];
    isExpanded: boolean;
    isFirstWeek: boolean;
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
}

const ProjectWeekRow: React.FC<ProjectWeekRowProps> = ({
    weekDays,
    currentDate,
    tasks,
    projectById,
    users,
    masterOptions,
    highlights,
    isExpanded,
    isFirstWeek,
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
}) => {
    const isCalendarDragging = useIsCalendarDragging();
    const weekStart = useMemo(() => startOfDay(weekDays[0]), [weekDays]);
    const weekEnd = useMemo(() => endOfDay(weekDays[6]), [weekDays]);

    const maxVisibleSlots = isExpanded ? 7 : 4;
    const slotHeight = isExpanded ? 28 : 24;
    const slotGap = 3;
    const headerHeight = isExpanded ? 34 : 30;
    const footerHeight = 24;

    // 2D Tetris Slot Packing Engine for multi-day & single-day project milestones
    const { visibleSegments, overflowByDay } = useMemo(() => {
        const grid: (Task | null)[][] = Array.from({ length: 7 }, () => []);
        const segments: ProjectTimelineSegment[] = [];
        const overflow: number[] = Array(7).fill(0);

        const weekTasks = tasks.filter((t) => {
            if (t.isUnscheduled) return false;
            const tStart = startOfDay(new Date(t.startDate || t.endDate));
            const tEnd = endOfDay(new Date(t.endDate || t.startDate));
            return tStart <= weekEnd && tEnd >= weekStart;
        });

        const sorted = [...weekTasks].sort((a, b) => {
            const startA = startOfDay(new Date(a.startDate || a.endDate)).getTime();
            const startB = startOfDay(new Date(b.startDate || b.endDate)).getTime();
            const endA = endOfDay(new Date(a.endDate || a.startDate)).getTime();
            const endB = endOfDay(new Date(b.endDate || b.startDate)).getTime();

            const durA = endA - startA;
            const durB = endB - startB;
            if (durA !== durB) return durB - durA;
            if (startA !== startB) return startA - startB;
            return (a.title || '').localeCompare(b.title || '');
        });

        sorted.forEach((task) => {
            const tStart = startOfDay(new Date(task.startDate || task.endDate));
            const tEnd = endOfDay(new Date(task.endDate || task.startDate));

            const startDayIndex = differenceInCalendarDays(tStart, weekStart);
            const endDayIndex = differenceInCalendarDays(tEnd, weekStart);

            const startCol = Math.max(0, startDayIndex);
            const endCol = Math.min(6, endDayIndex);
            if (startCol > 6 || endCol < 0) return;

            let rowIndex = 0;
            while (true) {
                let isFree = true;
                for (let c = startCol; c <= endCol; c++) {
                    if (grid[c][rowIndex] !== undefined) {
                        isFree = false;
                        break;
                    }
                }
                if (isFree) break;
                rowIndex++;
            }

            for (let c = startCol; c <= endCol; c++) {
                grid[c][rowIndex] = task;
            }

            if (rowIndex < maxVisibleSlots) {
                segments.push({
                    task,
                    startCol,
                    endCol,
                    span: endCol - startCol + 1,
                    slotIndex: rowIndex,
                    isRealStart: startDayIndex >= 0,
                    isRealEnd: endDayIndex <= 6,
                    continuesFromPrev: startDayIndex < 0,
                    continuesToNext: endDayIndex > 6,
                });
            } else {
                for (let c = startCol; c <= endCol; c++) {
                    overflow[c]++;
                }
            }
        });

        return { visibleSegments: segments, overflowByDay: overflow };
    }, [maxVisibleSlots, tasks, weekEnd, weekStart]);

    const hasAnyOverflow = overflowByDay.some((count) => count > 0);
    const totalRowMinHeight =
        headerHeight +
        maxVisibleSlots * slotHeight +
        (maxVisibleSlots - 1) * slotGap +
        (hasAnyOverflow ? footerHeight + 8 : 10);

    return (
        <div
            className="relative w-full border-b border-pink-100/80 bg-pink-100/60 flex flex-col hover:z-20"
            style={{ minHeight: `${totalRowMinHeight}px` }}
        >
            {/* 1. Background 7-Column Day Grid */}
            <div className="grid grid-cols-7 gap-px w-full h-full absolute inset-0 z-0">
                {weekDays.map((day, colIndex) => {
                    const isCurrentMonth = isSameMonth(day, currentDate);
                    const isTodayDate = isToday(day);
                    const isDragOver = Boolean(dragOverDate && isSameDay(day, dragOverDate));
                    const isWeekend = colIndex === 0 || colIndex === 6;
                    const dayHighlight = highlights.find((h) => isSameDay(h.date, day));

                    let highlightLabel = '';
                    if (dayHighlight) {
                        const typeOpt = masterOptions.find(
                            (o) => o.type === 'EVENT_TYPE' && o.key === dayHighlight.typeKey
                        );
                        highlightLabel = dayHighlight.note || typeOpt?.label || '';
                    }

                    const bgClass = isDragOver
                        ? 'bg-pink-50/90 ring-2 ring-inset ring-pink-300'
                        : isTodayDate
                          ? 'bg-rose-50/35'
                          : !isCurrentMonth
                            ? 'bg-slate-50/55'
                            : isWeekend
                              ? 'bg-sky-50/25 hover:bg-rose-50/30'
                              : 'bg-white hover:bg-rose-50/25';

                    const dayTasks = getTasksForDay(day);

                    return (
                        <div
                            key={day.toISOString()}
                            onClick={() => onDayClick(day, dayTasks)}
                            onDragOver={(e) => onDragOver(e, day)}
                            onDragLeave={onDragLeave}
                            onDrop={(e) => onDrop(e, day)}
                            className={`group/cell relative flex flex-col p-1.5 cursor-pointer select-none transition-colors ${bgClass}`}
                        >
                            {/* Day Header Row */}
                            <div
                                className="flex items-center justify-between gap-1 w-full"
                                style={{ height: `${headerHeight - 8}px` }}
                            >
                                <div className="flex items-center gap-1 min-w-0">
                                    <span
                                        className={`inline-flex items-center justify-center rounded-lg tabular-nums ${
                                            isExpanded
                                                ? 'text-xs w-6 h-6'
                                                : 'text-[11px] w-5 h-5 md:w-6 md:h-6'
                                        } ${
                                            isTodayDate
                                                ? 'bg-gradient-to-br from-rose-200 via-pink-200 to-violet-200 text-rose-950 border border-pink-300/80 font-bold shadow-2xs'
                                                : !isCurrentMonth
                                                  ? 'text-slate-300 font-medium'
                                                  : isWeekend
                                                    ? 'text-rose-400 font-semibold'
                                                    : 'text-slate-700 font-semibold'
                                        }`}
                                    >
                                        {format(day, 'd')}
                                    </span>

                                    {highlightLabel && (
                                        <span
                                            title={highlightLabel}
                                            className="hidden lg:inline text-[10px] font-medium text-amber-700 truncate max-w-[90px]"
                                        >
                                            {highlightLabel}
                                        </span>
                                    )}
                                </div>

                                {/* Quick Add Button on Hover */}
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onQuickAddOnDay(day);
                                    }}
                                    aria-label={`เพิ่มขั้นตอนงานวันที่ ${format(day, 'd')}`}
                                    title="เพิ่มขั้นตอนงานในวันนี้"
                                    className="w-5 h-5 rounded-md flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 opacity-0 group-hover/cell:opacity-100 focus:opacity-100 transition-opacity shrink-0"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* 2. Multi-Day Overlaid Slot Layer */}
            <div
                className="absolute left-0 right-0 pointer-events-none px-0.5 z-10"
                style={{
                    top: `${headerHeight}px`,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                    gridTemplateRows: `repeat(${maxVisibleSlots}, ${slotHeight}px)`,
                    rowGap: `${slotGap}px`,
                }}
            >
                {visibleSegments.map((segment) => (
                    <div
                        key={`${segment.task.id}-${segment.startCol}-${segment.slotIndex}`}
                        className={`${
                            isCalendarDragging ? 'pointer-events-none' : 'pointer-events-auto'
                        } h-full relative hover:z-30`}
                        style={{
                            gridColumn: `${segment.startCol + 1} / span ${segment.span}`,
                            gridRow: `${segment.slotIndex + 1}`,
                        }}
                    >
                        <ProjectMultiDayPill
                            segment={segment}
                            project={segment.task.projectId ? projectById.get(segment.task.projectId) : undefined}
                            users={users}
                            masterOptions={masterOptions}
                            isExpanded={isExpanded}
                            isFirstWeek={isFirstWeek}
                            onDragStart={onTaskDragStart}
                            onClick={onTaskClick}
                            onContextMenu={
                                onTaskContextMenu
                                    ? (e, t) => onTaskContextMenu(e, t, weekDays[segment.startCol])
                                    : undefined
                            }
                        />
                    </div>
                ))}
            </div>

            {/* 3. Non-Overlapping Overflow Row */}
            {hasAnyOverflow && (
                <div
                    className="absolute left-0 right-0 bottom-1 pointer-events-none z-10 px-1"
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                        columnGap: '4px',
                        height: `${footerHeight}px`,
                    }}
                >
                    {weekDays.map((day, colIndex) => {
                        const overflowCount = overflowByDay[colIndex];
                        if (overflowCount <= 0) return <div key={colIndex} />;

                        const dayTasks = getTasksForDay(day);
                        return (
                            <div
                                key={colIndex}
                                className={`flex items-center px-0.5 ${
                                    isCalendarDragging ? 'pointer-events-none' : 'pointer-events-auto'
                                }`}
                            >
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onDayClick(day, dayTasks);
                                    }}
                                    className="w-full text-left px-2 py-0.5 rounded-md text-[10px] font-semibold text-violet-800 bg-violet-50/90 border border-violet-200/70 hover:bg-violet-100 transition-colors truncate tabular-nums"
                                >
                                    +{overflowCount} งานเพิ่มเติม
                                </button>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default memo(ProjectWeekRow);
