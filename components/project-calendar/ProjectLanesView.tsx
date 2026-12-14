import React, { memo, useMemo, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    format,
    isToday,
    isSameDay,
    startOfDay,
    endOfDay,
} from 'date-fns';
import {
    Plus,
    Pin,
    FolderKanban,
    AlertTriangle,
    RotateCcw,
    FilterX,
    EyeOff,
    ArrowUpDown,
} from 'lucide-react';
import { Task, CalendarHighlight, MasterOption, User } from '../../types';
import {
    Project,
    ProjectPortfolioSortMode,
    ProjectUrgencySummary,
} from '../../types/project';
import {
    PROJECT_WEEKDAYS,
    PROJECT_STATUS_META,
    PROJECT_HEALTH_META,
    PROJECT_SORT_OPTIONS,
    getProjectColorPreset,
} from '../../constants/projectConstants';
import {
    computeProjectUrgencySummary,
    findTaskDependencyConflict,
    packLaneTasks,
    sortProjectsByPortfolioMode,
} from '../../utils/projectPortfolioUtils';
import FilterDropdown from '../common/FilterDropdown';
import ProjectMultiDayPill, { ProjectTimelineSegment } from './ProjectMultiDayPill';
import ProjectThumbnail from './ProjectThumbnail';
import { useIsCalendarDragging } from '../../utils/calendarDragStore';
import {
    CalendarNavDirection,
    PROJECT_CAL_COLLAPSE_SPRING,
    PROJECT_CAL_EASE,
    periodViewportVariants,
    TACTILE_TAP,
} from './motion/projectCalendarMotion';

interface ProjectLanesViewProps {
    days: Date[];
    navDirection: CalendarNavDirection;
    periodKey: string;
    currentDate: Date;
    tasks: Task[];
    allProjectTasks: Task[];
    projects: Project[];
    pinnedProjects: Project[];
    projectById: Map<string, Project>;
    selectedProjectIds: string[];
    includeArchivedProjects: boolean;
    hideEmptyProjects: boolean;
    portfolioSort: ProjectPortfolioSortMode;
    users: User[];
    masterOptions: MasterOption[];
    highlights: CalendarHighlight[];
    isExpanded: boolean;
    isLoading: boolean;
    projectsTotalCount: number;
    hasActiveFilters: boolean;
    error: string | null;
    isMissingTable: boolean;
    dragOverDate: Date | null;
    onQuickAddInProject: (projectId: string | null, date: Date) => void;
    onDragOver: (e: React.DragEvent, day: Date) => void;
    onDragLeave: () => void;
    onDrop: (e: React.DragEvent, day: Date) => void;
    onTaskDragStart: (e: React.DragEvent, taskId: string) => void;
    onTaskClick: (task: Task) => void;
    onTaskContextMenu?: (e: React.MouseEvent, task: Task, date: Date) => void;
    onTogglePinProject: (project: Project) => void;
    onUploadProjectThumbnail?: (projectId: string, file: File) => Promise<string | null>;
    onToggleHideEmptyProjects: () => void;
    onPortfolioSortChange: (mode: ProjectPortfolioSortMode) => void;
    onOpenProjectWorkspace: (project: Project) => void;
    onRetry: () => void;
    onResetFilters: () => void;
    onCreateProject: () => void;
}

interface LaneItem {
    key: string;
    project: Project | null;
    tasks: Task[];
    allTasksForProject: Task[];
    urgency: ProjectUrgencySummary | null;
    segments: ProjectTimelineSegment[];
    slotCount: number;
}

export const ProjectLanesView: React.FC<ProjectLanesViewProps> = ({
    days,
    navDirection,
    periodKey,
    tasks,
    allProjectTasks,
    projects,
    pinnedProjects,
    projectById,
    selectedProjectIds,
    includeArchivedProjects,
    hideEmptyProjects,
    portfolioSort,
    users,
    masterOptions,
    highlights,
    isExpanded,
    isLoading,
    projectsTotalCount,
    hasActiveFilters,
    error,
    isMissingTable,
    dragOverDate,
    onQuickAddInProject,
    onDragOver,
    onDragLeave,
    onDrop,
    onTaskDragStart,
    onTaskClick,
    onTaskContextMenu,
    onTogglePinProject,
    onUploadProjectThumbnail,
    onToggleHideEmptyProjects,
    onPortfolioSortChange,
    onOpenProjectWorkspace,
    onRetry,
    onResetFilters,
    onCreateProject,
}) => {
    const isCalendarDragging = useIsCalendarDragging();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const pendingProjectIdRef = useRef<string | null>(null);
    const [uploadingProjectId, setUploadingProjectId] = useState<string | null>(null);

    const handleTriggerThumbnailUpload = useCallback((projectId: string) => {
        pendingProjectIdRef.current = projectId;
        fileInputRef.current?.click();
    }, []);

    const handleThumbnailFileChange = useCallback(
        async (e: React.ChangeEvent<HTMLInputElement>) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            const targetProjectId = pendingProjectIdRef.current;
            pendingProjectIdRef.current = null;
            if (!file || !targetProjectId || !onUploadProjectThumbnail) return;

            setUploadingProjectId(targetProjectId);
            try {
                await onUploadProjectThumbnail(targetProjectId, file);
            } finally {
                setUploadingProjectId((curr) => (curr === targetProjectId ? null : curr));
            }
        },
        [onUploadProjectThumbnail]
    );

    const rangeStart = useMemo(() => startOfDay(days[0] || new Date()), [days]);
    const rangeEnd = useMemo(() => endOfDay(days[days.length - 1] || new Date()), [days]);

    const defaultAddDate = useMemo(() => {
        const now = startOfDay(new Date());
        if (now >= rangeStart && now <= rangeEnd) return now;
        return days[0] || now;
    }, [days, rangeEnd, rangeStart]);

    // Group tasks by projectId and apply portfolio urgency sorting + hideEmptyProjects filter
    const lanes = useMemo<LaneItem[]>(() => {
        const tasksByProject = new Map<string, Task[]>();
        const allTasksByProject = new Map<string, Task[]>();
        const orphanTasks: Task[] = [];

        allProjectTasks.forEach((t) => {
            if (!t.projectId) return;
            const arr = allTasksByProject.get(t.projectId) || [];
            arr.push(t);
            allTasksByProject.set(t.projectId, arr);
        });

        tasks.forEach((task) => {
            if (task.projectId) {
                const list = tasksByProject.get(task.projectId) || [];
                list.push(task);
                tasksByProject.set(task.projectId, list);
            } else {
                orphanTasks.push(task);
            }
        });

        const mergedProjects = new Map<string, Project>();
        pinnedProjects.forEach((p) => mergedProjects.set(p.id, p));
        projects.forEach((p) => mergedProjects.set(p.id, p));
        projectById.forEach((p, id) => {
            if (!mergedProjects.has(id)) mergedProjects.set(id, p);
        });

        const selectedSet = new Set(selectedProjectIds);
        const visibleProjects = Array.from(mergedProjects.values()).filter((p) => {
            if (selectedSet.size > 0) return selectedSet.has(p.id);
            if (!includeArchivedProjects && p.status === 'ARCHIVED') return false;
            return true;
        });

        const urgencyMap = new Map<string, ProjectUrgencySummary>();
        visibleProjects.forEach((project) => {
            const pAllTasks = allTasksByProject.get(project.id) || [];
            urgencyMap.set(project.id, computeProjectUrgencySummary(project, pAllTasks));
        });

        const sortedProjects = sortProjectsByPortfolioMode(
            visibleProjects,
            urgencyMap,
            portfolioSort
        );

        const builtLanes: LaneItem[] = [];
        sortedProjects.forEach((project) => {
            const laneTasks = tasksByProject.get(project.id) || [];
            const { segments, slotCount } = packLaneTasks(
                laneTasks,
                rangeStart,
                rangeEnd,
                days.length
            );
            if (hideEmptyProjects && selectedSet.size === 0 && segments.length === 0) {
                return;
            }
            builtLanes.push({
                key: project.id,
                project,
                tasks: laneTasks,
                allTasksForProject: allTasksByProject.get(project.id) || laneTasks,
                urgency: urgencyMap.get(project.id) || null,
                segments,
                slotCount,
            });
        });

        if (orphanTasks.length > 0 && selectedSet.size === 0) {
            const { segments, slotCount } = packLaneTasks(
                orphanTasks,
                rangeStart,
                rangeEnd,
                days.length
            );
            if (segments.length > 0) {
                builtLanes.push({
                    key: '__orphan__',
                    project: null,
                    tasks: orphanTasks,
                    allTasksForProject: orphanTasks,
                    urgency: null,
                    segments,
                    slotCount,
                });
            }
        }

        return builtLanes;
    }, [
        allProjectTasks,
        days.length,
        hideEmptyProjects,
        includeArchivedProjects,
        pinnedProjects,
        portfolioSort,
        projectById,
        projects,
        rangeEnd,
        rangeStart,
        selectedProjectIds,
        tasks,
    ]);

    const dayColWidth = isExpanded ? 52 : 44;
    const timelineMinWidth = days.length * dayColWidth;
    const slotHeight = isExpanded ? 28 : 24;
    const slotGap = 4;

    // 1. Loading State
    if (isLoading && projectsTotalCount === 0 && tasks.length === 0) {
        return (
            <div className="flex-1 min-h-0 flex flex-col bg-white overflow-hidden">
                <div className="h-11 border-b border-pink-100 bg-gradient-to-r from-rose-50/75 via-white to-sky-50/75 shrink-0" />
                <div className="flex-1 divide-y divide-pink-100/75 p-4 space-y-3">
                    {Array.from({ length: 5 }).map((_, idx) => (
                        <div key={idx} className="flex items-center gap-4 py-2 animate-pulse">
                            <div className="w-48 h-10 rounded-xl bg-rose-100/60 shrink-0" />
                            <div className="flex-1 h-8 rounded-xl bg-sky-100/60" />
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div className="relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
            {/* Shared Hidden File Input for 1-Click Lane Thumbnail Upload */}
            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleThumbnailFileChange}
                className="hidden"
            />

            {/* Inline Error Banner (Smooth Collapse) */}
            <AnimatePresence initial={false}>
                {error && (
                    <motion.div
                        key="lanes-error-banner"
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

            {/* Empty State when 0 lanes match */}
            {lanes.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-gradient-to-b from-white via-rose-50/20 to-sky-50/20">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-100 via-pink-100 to-violet-100 border border-pink-200 flex items-center justify-center text-rose-600 mb-3">
                        <FolderKanban className="w-6 h-6" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-800">
                        {hasActiveFilters
                            ? 'ไม่พบโปรเจกต์ที่ตรงกับตัวกรอง'
                            : 'ยังไม่มีโปรเจกต์สำหรับมุมมองแยกแถว'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 max-w-sm">
                        {hasActiveFilters
                            ? 'ลองล้างตัวกรองเพื่อดูโปรเจกต์ทั้งหมดในองค์กร'
                            : 'สร้างโปรเจกต์ใหม่เพื่อวางไทม์ไลน์แยกแต่ละแถวให้เห็นภาพรวมชัดเจน'}
                    </p>
                    <div className="mt-4 flex items-center gap-2">
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={onResetFilters}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-pink-200 text-xs font-semibold text-slate-700 hover:bg-rose-50/70"
                            >
                                <FilterX className="w-3.5 h-3.5" />
                                ล้างตัวกรอง
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onCreateProject}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 hover:from-rose-300/90 hover:to-violet-300/90 text-rose-950 border border-rose-300/75 text-xs font-bold shadow-2xs"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            สร้างโปรเจกต์ใหม่
                        </button>
                    </div>
                </div>
            ) : (
                /* Synchronized 2D Scrollable Lanes Matrix */
                <div
                    className={`flex-1 min-h-0 overflow-auto overscroll-contain ultra-slim-scroll bg-white ${
                        isExpanded ? '' : 'pb-20 lg:pb-0'
                    }`}
                >
                    <div className="min-w-full w-max flex flex-col">
                        {/* Sticky Top Date Header */}
                        <div className="sticky top-0 z-20 flex border-b border-pink-100/90 bg-gradient-to-r from-rose-50/95 via-white to-sky-50/95 backdrop-blur-sm">
                            {/* Top-Left Corner: Project Count + Hide Empty Toggle + Urgency Sort */}
                            <div className="sticky left-0 z-30 w-[224px] sm:w-[280px] shrink-0 px-2.5 sm:px-3 py-2 border-r border-pink-100/90 bg-gradient-to-r from-rose-50/95 to-white flex flex-col justify-center gap-1.5">
                                <div className="flex items-center justify-between gap-1.5">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                        <span className="text-xs font-bold text-slate-700 truncate">
                                            โปรเจกต์
                                        </span>
                                        <span className="px-1.5 py-0.5 rounded-md bg-rose-100/80 text-rose-900 text-[10px] font-bold tabular-nums shrink-0">
                                            {lanes.length}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={onToggleHideEmptyProjects}
                                        aria-pressed={hideEmptyProjects}
                                        title="ซ่อนโปรเจกต์ที่ไม่มีงานในช่วงเวลานี้"
                                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold inline-flex items-center gap-1 transition-colors shrink-0 ${
                                            hideEmptyProjects
                                                ? 'bg-violet-100 border-violet-300 text-violet-900'
                                                : 'bg-white border-pink-200/75 text-slate-500 hover:bg-rose-50/70'
                                        }`}
                                    >
                                        <EyeOff className="w-3 h-3" />
                                        <span>ซ่อนว่าง</span>
                                    </button>
                                </div>
                                <FilterDropdown
                                    label="เรียงโปรเจกต์"
                                    value={portfolioSort}
                                    onChange={(val) =>
                                        onPortfolioSortChange(val as ProjectPortfolioSortMode)
                                    }
                                    options={PROJECT_SORT_OPTIONS.map((o) => ({
                                        key: o.key,
                                        label: o.label,
                                    }))}
                                    icon={<ArrowUpDown className="w-3 h-3" />}
                                    showAllOption={false}
                                    clearable={false}
                                    searchable={false}
                                    usePortal
                                    size="sm"
                                    accent="pastel"
                                    panelWidthClass="w-56"
                                    buttonClassName="w-full min-h-[28px] py-1 text-[11px]"
                                />
                            </div>

                            {/* Day Columns Header (Directional Slide on Period Change) */}
                            <div
                                className="flex-1 overflow-hidden"
                                style={{ minWidth: `${timelineMinWidth}px` }}
                            >
                                <AnimatePresence mode="wait" custom={navDirection} initial={false}>
                                    <motion.div
                                        key={periodKey}
                                        custom={navDirection}
                                        variants={periodViewportVariants}
                                        initial="enter"
                                        animate="center"
                                        exit="exit"
                                        className="grid divide-x divide-pink-100/70"
                                        style={{
                                            gridTemplateColumns: `repeat(${days.length}, minmax(${dayColWidth}px, 1fr))`,
                                        }}
                                    >
                                        {days.map((day) => {
                                            const isTodayDate = isToday(day);
                                            const dow = day.getDay();
                                            const isWeekend = dow === 0 || dow === 6;
                                            const dayHighlight = highlights.find((h) =>
                                                isSameDay(h.date, day)
                                            );

                                                    return (
                                                <div
                                                    key={day.toISOString()}
                                                    title={dayHighlight?.note || undefined}
                                                    className={`py-1.5 px-1 flex flex-col items-center justify-center text-center select-none ${
                                                        isTodayDate ? 'bg-rose-100/60' : isWeekend ? 'bg-sky-50/35' : ''
                                                    }`}
                                                >
                                                    <span className={`text-[10px] font-semibold ${isWeekend ? 'text-rose-400' : 'text-slate-400'}`}>
                                                        {PROJECT_WEEKDAYS[dow]}
                                                    </span>
                                                    <span
                                                        className={`mt-0.5 w-6 h-6 rounded-lg inline-flex items-center justify-center text-xs tabular-nums ${
                                                            isTodayDate
                                                                ? 'bg-gradient-to-br from-rose-200 via-pink-200 to-violet-200 text-rose-950 border border-pink-300 font-bold shadow-2xs'
                                                                : isWeekend
                                                                  ? 'text-rose-500 font-semibold'
                                                                  : 'text-slate-700 font-semibold'
                                                        }`}
                                                    >
                                                        {format(day, 'd')}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </motion.div>
                                </AnimatePresence>
                            </div>
                        </div>

                        {/* Project Horizontal Lanes */}
                        <div className="divide-y divide-pink-100/85">
                            {lanes.map((lane, laneIdx) => {
                                const proj = lane.project;
                                const preset = getProjectColorPreset(proj?.color);
                                const statusMeta = proj
                                    ? PROJECT_STATUS_META[proj.status]
                                    : null;
                                const laneHeight = Math.max(
                                    60,
                                    12 +
                                        lane.slotCount * slotHeight +
                                        Math.max(0, lane.slotCount - 1) * slotGap +
                                        12
                                );

                                return (
                                    <motion.div
                                        key={lane.key}
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        transition={{
                                            duration: 0.16,
                                            delay: Math.min(laneIdx * 0.018, 0.12),
                                            ease: PROJECT_CAL_EASE,
                                        }}
                                        className="flex group/lane hover:bg-rose-50/20"
                                        style={{ minHeight: `${laneHeight}px` }}
                                    >
                                        {/* Sticky Left Project Summary Cell */}
                                        <div className="sticky left-0 z-20 w-[224px] sm:w-[280px] shrink-0 bg-white group-hover/lane:bg-rose-50/30 border-r border-pink-100/90 px-2.5 sm:px-3 py-2 flex items-center gap-2">
                                            <span
                                                className={`w-1 self-stretch rounded-full shrink-0 ${preset.swatchBg}`}
                                                aria-hidden="true"
                                            />
                                            <ProjectThumbnail
                                                size={isExpanded ? 'md' : 'sm'}
                                                name={proj ? proj.name : 'โปรเจกต์อื่นๆ'}
                                                code={proj?.code}
                                                color={proj?.color}
                                                thumbnailUrl={proj?.thumbnailUrl}
                                                editable={Boolean(proj && onUploadProjectThumbnail)}
                                                isUploading={Boolean(proj && uploadingProjectId === proj.id)}
                                                onClick={
                                                    proj && onUploadProjectThumbnail
                                                        ? () => handleTriggerThumbnailUpload(proj.id)
                                                        : undefined
                                                }
                                            />
                                            <div className="min-w-0 flex-1 space-y-1">
                                                <div className="flex items-start justify-between gap-1 min-w-0">
                                                    {proj ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => onOpenProjectWorkspace(proj)}
                                                            title="เปิด Workspace โปรเจกต์ (ภาพรวม / เฟส / ทีม / งบ)"
                                                            className="min-w-0 flex-1 text-left group/title focus:outline-none"
                                                        >
                                                            {proj.code && (
                                                                <span className="inline-block text-[10px] font-mono font-bold text-slate-400 tabular-nums mr-1">
                                                                    {proj.code}
                                                                </span>
                                                            )}
                                                            <p className="text-xs font-bold text-slate-800 group-hover/title:text-rose-700 leading-snug line-clamp-2 transition-colors">
                                                                {proj.name}
                                                            </p>
                                                        </button>
                                                    ) : (
                                                        <div className="min-w-0 flex-1">
                                                            <p className="text-xs font-bold text-slate-800 leading-snug line-clamp-2">
                                                                โปรเจกต์อื่นๆ
                                                            </p>
                                                        </div>
                                                    )}

                                                    <div className="flex items-center gap-0.5 shrink-0">
                                                        {proj && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    onTogglePinProject(proj)
                                                                }
                                                                aria-label={
                                                                    proj.isPinned
                                                                        ? `ถอนหมุด ${proj.name}`
                                                                        : `ปักหมุด ${proj.name}`
                                                                }
                                                                title={
                                                                    proj.isPinned
                                                                        ? 'ถอนหมุดจากแถบด่วน'
                                                                        : 'ปักหมุดไว้บนแถบด่วน'
                                                                }
                                                                className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors ${
                                                                    proj.isPinned
                                                                        ? 'text-rose-500 bg-rose-50 hover:bg-rose-100'
                                                                        : 'text-slate-300 hover:text-rose-500 hover:bg-rose-50 opacity-0 group-hover/lane:opacity-100 focus:opacity-100'
                                                                }`}
                                                            >
                                                                <Pin className="w-3 h-3" />
                                                            </button>
                                                        )}

                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                onQuickAddInProject(
                                                                    proj?.id || null,
                                                                    defaultAddDate
                                                                )
                                                            }
                                                            aria-label={`เพิ่มขั้นตอนงานใน ${proj ? proj.name : 'โปรเจกต์'}`}
                                                            title="เพิ่มขั้นตอนงานในโปรเจกต์นี้"
                                                            className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-100/70 transition-colors"
                                                        >
                                                            <Plus className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-1.5 text-[10px] text-slate-500 min-w-0 tabular-nums">
                                                    {lane.urgency ? (
                                                        <span className="inline-flex items-center gap-1 truncate">
                                                            <span
                                                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${PROJECT_HEALTH_META[lane.urgency.computedHealth].dotClass}`}
                                                            />
                                                            <span className={`font-semibold truncate ${PROJECT_HEALTH_META[lane.urgency.computedHealth].textClass}`}>
                                                                {PROJECT_HEALTH_META[lane.urgency.computedHealth].label}
                                                            </span>
                                                        </span>
                                                    ) : (
                                                        statusMeta && (
                                                            <span className="inline-flex items-center gap-1 truncate">
                                                                <span
                                                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`}
                                                                />
                                                                <span className="truncate">
                                                                    {statusMeta.label}
                                                                </span>
                                                            </span>
                                                        )
                                                    )}
                                                    {lane.urgency && (
                                                        <>
                                                            <span className="text-slate-300">·</span>
                                                            <span className="font-bold text-slate-700 shrink-0">
                                                                {lane.urgency.progressPercent}%
                                                            </span>
                                                        </>
                                                    )}
                                                    <span className="text-slate-300">·</span>
                                                    <span className="font-semibold text-slate-600 shrink-0">
                                                        {lane.segments.length} งาน
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Right Timeline Track (Directional Period Slide — keeps Left Sticky Card anchored & tooltips unclipped) */}
                                        <div
                                            className="flex-1 relative overflow-x-clip"
                                            style={{ minWidth: `${timelineMinWidth}px` }}
                                        >
                                            <AnimatePresence
                                                mode="wait"
                                                custom={navDirection}
                                                initial={false}
                                            >
                                                <motion.div
                                                    key={periodKey}
                                                    custom={navDirection}
                                                    variants={periodViewportVariants}
                                                    initial="enter"
                                                    animate="center"
                                                    exit="exit"
                                                    className="relative h-full w-full"
                                                >
                                                    {/* Background Day Grid Cells */}
                                                    <div
                                                        className="absolute inset-0 grid divide-x divide-pink-100/65 z-0"
                                                        style={{
                                                            gridTemplateColumns: `repeat(${days.length}, minmax(${dayColWidth}px, 1fr))`,
                                                        }}
                                                    >
                                                        {days.map((day) => {
                                                            const isTodayDate = isToday(day);
                                                            const dow = day.getDay();
                                                            const isWeekend = dow === 0 || dow === 6;
                                                            const isDragOver = Boolean(
                                                                dragOverDate &&
                                                                    isSameDay(day, dragOverDate)
                                                            );

                                                            return (
                                                                <div
                                                                    key={day.toISOString()}
                                                                    onClick={() =>
                                                                        onQuickAddInProject(
                                                                            proj?.id || null,
                                                                            day
                                                                        )
                                                                    }
                                                                    onDragOver={(e) =>
                                                                        onDragOver(e, day)
                                                                    }
                                                                    onDragLeave={onDragLeave}
                                                                    onDrop={(e) => onDrop(e, day)}
                                                                    title={`คลิกเพื่อเพิ่มขั้นตอนงานวันที่ ${format(day, 'd/M')} ใน ${proj ? proj.name : 'โปรเจกต์'}`}
                                                                    className={`h-full cursor-pointer transition-colors ${
                                                                        isDragOver
                                                                            ? 'bg-pink-100/70 ring-2 ring-inset ring-pink-300'
                                                                            : isTodayDate
                                                                              ? 'bg-rose-50/35 hover:bg-rose-100/40'
                                                                              : isWeekend
                                                                                ? 'bg-sky-50/20 hover:bg-rose-50/30'
                                                                                : 'hover:bg-rose-50/25'
                                                                    }`}
                                                                />
                                                            );
                                                        })}
                                                    </div>

                                                    {/* Stacked Timeline Task Bars */}
                                                    <div
                                                        className="relative z-10 pointer-events-none py-3"
                                                        style={{
                                                            display: 'grid',
                                                            gridTemplateColumns: `repeat(${days.length}, minmax(${dayColWidth}px, 1fr))`,
                                                            gridTemplateRows: `repeat(${lane.slotCount}, ${slotHeight}px)`,
                                                            rowGap: `${slotGap}px`,
                                                        }}
                                                    >
                                                        {lane.segments.map((segment) => (
                                                            <div
                                                                key={`${segment.task.id}-${segment.startCol}-${segment.slotIndex}`}
                                                                className={`${
                                                                    isCalendarDragging
                                                                        ? 'pointer-events-none'
                                                                        : 'pointer-events-auto'
                                                                } h-full relative hover:z-30`}
                                                                style={{
                                                                    gridColumn: `${segment.startCol + 1} / span ${segment.span}`,
                                                                    gridRow: `${segment.slotIndex + 1}`,
                                                                }}
                                                            >
                                                                <ProjectMultiDayPill
                                                                    segment={segment}
                                                                    project={proj || undefined}
                                                                    users={users}
                                                                    masterOptions={masterOptions}
                                                                    isExpanded={isExpanded}
                                                                    isFirstWeek={laneIdx === 0}
                                                                    hasDependencyConflict={Boolean(
                                                                        findTaskDependencyConflict(segment.task, lane.allTasksForProject)
                                                                    )}
                                                                    onDragStart={onTaskDragStart}
                                                                    onClick={onTaskClick}
                                                                    onContextMenu={
                                                                        onTaskContextMenu
                                                                            ? (e, t) =>
                                                                                  onTaskContextMenu(
                                                                                      e,
                                                                                      t,
                                                                                      days[segment.startCol] || defaultAddDate
                                                                                  )
                                                                            : undefined
                                                                    }
                                                                />
                                                            </div>
                                                        ))}
                                                    </div>
                                                </motion.div>
                                            </AnimatePresence>
                                        </div>
                                    </motion.div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default memo(ProjectLanesView);
