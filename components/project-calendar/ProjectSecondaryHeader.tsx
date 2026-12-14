import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Pin,
    Plus,
    X,
    Check,
    Flame,
    CheckCircle2,
    RotateCcw,
    FilterX,
    Layers,
} from 'lucide-react';
import { Project } from '../../types/project';
import { getProjectColorPreset } from '../../constants/projectConstants';
import ProjectThumbnail from './ProjectThumbnail';
import {
    PROJECT_CAL_SPRING,
    PROJECT_CAL_COLLAPSE_SPRING,
    TACTILE_TAP,
    TACTILE_ICON_TAP,
} from './motion/projectCalendarMotion';

interface ProjectSecondaryHeaderProps {
    show: boolean;
    pinnedProjects: Project[];
    selectedProjectIds: string[];
    taskCountByProject: Map<string, number>;
    urgentOnly: boolean;
    showCompleted: boolean;
    hasActiveFilters: boolean;
    onToggleProject: (projectId: string) => void;
    onClearProjectSelection: () => void;
    onTogglePinProject: (project: Project) => Promise<boolean> | boolean | void;
    onOpenDirectory: () => void;
    onToggleUrgentOnly: () => void;
    onToggleShowCompleted: () => void;
    onResetAllFilters: () => void;
}

export const ProjectSecondaryHeader: React.FC<ProjectSecondaryHeaderProps> = ({
    show,
    pinnedProjects,
    selectedProjectIds,
    taskCountByProject,
    urgentOnly,
    showCompleted,
    hasActiveFilters,
    onToggleProject,
    onClearProjectSelection,
    onTogglePinProject,
    onOpenDirectory,
    onToggleUrgentOnly,
    onToggleShowCompleted,
    onResetAllFilters,
}) => {
    const [isEditPinsMode, setIsEditPinsMode] = useState(false);
    const [recentlyUnpinned, setRecentlyUnpinned] = useState<Project | null>(null);
    const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (!show) {
            setIsEditPinsMode(false);
        }
    }, [show]);

    useEffect(() => {
        return () => {
            if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        };
    }, []);

    const handleUnpin = useCallback(
        async (project: Project) => {
            const res = await onTogglePinProject(project);
            if (res !== false) {
                if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
                setRecentlyUnpinned({ ...project, isPinned: false });
                undoTimerRef.current = setTimeout(() => {
                    setRecentlyUnpinned(null);
                }, 5000);
            }
        },
        [onTogglePinProject]
    );

    const handleUndoUnpin = useCallback(async () => {
        if (!recentlyUnpinned) return;
        const target = recentlyUnpinned;
        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        setRecentlyUnpinned(null);
        await onTogglePinProject({ ...target, isPinned: false });
    }, [onTogglePinProject, recentlyUnpinned]);

    const selectedSet = new Set(selectedProjectIds);

    return (
        <AnimatePresence initial={false}>
            {show && (
                <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={PROJECT_CAL_COLLAPSE_SPRING}
                    className="shrink-0 overflow-hidden bg-gradient-to-r from-rose-50/60 via-white to-sky-50/60 border-b border-pink-100/90 z-20"
                >
                    <div className="px-3 sm:px-5 py-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2 min-w-0">
                        {/* Left: Pinned Project Quick Chips (gap-0 + explicit marginLeft avoids phantom-gap jumps) */}
                        <div className="flex items-center gap-0 overflow-x-auto ultra-slim-scroll py-1 flex-1 min-w-0">
                            {/* All Projects Chip */}
                            <motion.button
                                type="button"
                                whileTap={TACTILE_TAP}
                                onClick={onClearProjectSelection}
                                title="แสดงขั้นตอนงานจากทุกโปรเจกต์"
                                className={`h-8 px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 ${
                                    selectedProjectIds.length === 0
                                        ? 'bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 text-rose-950 border-rose-300/80 shadow-2xs'
                                        : 'bg-white/95 text-slate-600 border-pink-200/75 hover:bg-rose-50/70 hover:text-rose-800'
                                }`}
                            >
                                <Layers className="w-3.5 h-3.5 shrink-0" />
                                <span>ทั้งหมด</span>
                            </motion.button>

                            {/* Pinned Project Chips */}
                            <AnimatePresence initial={false}>
                                {pinnedProjects.map((project) => {
                                    const preset = getProjectColorPreset(project.color);
                                    const isSelected = selectedSet.has(project.id);
                                    const count = taskCountByProject.get(project.id) || 0;

                                    return (
                                        <motion.div
                                            key={project.id}
                                            initial={{ width: 0, opacity: 0, marginLeft: 0, scale: 0.92 }}
                                            animate={{ width: 'auto', opacity: 1, marginLeft: 6, scale: 1 }}
                                            exit={{ width: 0, opacity: 0, marginLeft: 0, scale: 0.92 }}
                                            transition={PROJECT_CAL_SPRING}
                                            className="relative shrink-0 overflow-visible"
                                        >
                                            <motion.button
                                                type="button"
                                                whileTap={isEditPinsMode ? undefined : TACTILE_TAP}
                                                onClick={() => {
                                                    if (isEditPinsMode) return;
                                                    onToggleProject(project.id);
                                                }}
                                                title={
                                                    project.code
                                                        ? `[${project.code}] ${project.name}`
                                                        : project.name
                                                }
                                                className={`h-8 pl-2.5 pr-2.5 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-0 border focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 ${
                                                    isEditPinsMode
                                                        ? 'bg-amber-50/80 border-amber-300 text-slate-700 cursor-default'
                                                        : isSelected
                                                          ? `${preset.barBg} ${preset.barBorder} ${preset.barText} ring-2 ring-pink-300/70 shadow-2xs`
                                                          : 'bg-white/95 border-pink-200/75 text-slate-700 hover:bg-rose-50/60 hover:border-pink-300'
                                                }`}
                                            >
                                                {project.thumbnailUrl ? (
                                                    <span className="mr-1.5 shrink-0 inline-flex">
                                                        <ProjectThumbnail
                                                            size="xs"
                                                            name={project.name}
                                                            code={project.code}
                                                            color={project.color}
                                                            thumbnailUrl={project.thumbnailUrl}
                                                        />
                                                    </span>
                                                ) : (
                                                    <span
                                                        className={`w-2.5 h-2.5 rounded-full shrink-0 mr-1.5 ${preset.swatchBg}`}
                                                        aria-hidden="true"
                                                    />
                                                )}
                                                {project.code && (
                                                    <span className="text-[10px] font-mono font-bold opacity-70 tabular-nums shrink-0 mr-1.5">
                                                        {project.code}
                                                    </span>
                                                )}
                                                <span className="truncate max-w-[140px]">
                                                    {project.name}
                                                </span>
                                                {count > 0 && (
                                                    <span
                                                        className={`ml-1.5 px-1.5 py-0.2 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                                                            isSelected
                                                                ? 'bg-white/85 text-slate-800'
                                                                : 'bg-rose-50 text-rose-700'
                                                        }`}
                                                    >
                                                        {count}
                                                    </span>
                                                )}
                                                <AnimatePresence initial={false}>
                                                    {isSelected && !isEditPinsMode && (
                                                        <motion.span
                                                            key="chip-check"
                                                            initial={{ width: 0, opacity: 0, marginLeft: 0, scale: 0.6 }}
                                                            animate={{ width: 12, opacity: 1, marginLeft: 5, scale: 1 }}
                                                            exit={{ width: 0, opacity: 0, marginLeft: 0, scale: 0.6 }}
                                                            transition={PROJECT_CAL_SPRING}
                                                            className="overflow-hidden inline-flex items-center justify-center shrink-0"
                                                        >
                                                            <Check className="w-3 h-3 shrink-0 opacity-80" />
                                                        </motion.span>
                                                    )}
                                                </AnimatePresence>
                                            </motion.button>

                                            <AnimatePresence>
                                                {isEditPinsMode && (
                                                    <motion.button
                                                        key="unpin-x"
                                                        type="button"
                                                        initial={{ opacity: 0, scale: 0.4 }}
                                                        animate={{ opacity: 1, scale: 1 }}
                                                        exit={{ opacity: 0, scale: 0.4 }}
                                                        whileTap={TACTILE_ICON_TAP}
                                                        transition={PROJECT_CAL_SPRING}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleUnpin(project);
                                                        }}
                                                        aria-label={`ถอนการปักหมุด ${project.name}`}
                                                        title={`ถอนการปักหมุด ${project.name}`}
                                                        className="absolute -top-1.5 -right-1.5 z-10 w-5 h-5 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-sm border-2 border-white focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                                                    >
                                                        <X className="w-2.5 h-2.5 stroke-[2.75]" />
                                                    </motion.button>
                                                )}
                                            </AnimatePresence>
                                        </motion.div>
                                    );
                                })}
                            </AnimatePresence>

                            {/* Manage / Pin More Projects */}
                            <motion.button
                                type="button"
                                whileTap={TACTILE_TAP}
                                onClick={onOpenDirectory}
                                title="เปิดรายชื่อโปรเจกต์ทั้งหมดเพื่อปักหมุดไว้บนแถบนี้"
                                className="ml-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-rose-700 bg-white/80 hover:bg-rose-50/70 border border-dashed border-pink-300/90 inline-flex items-center gap-1 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                            >
                                <Plus className="w-3.5 h-3.5 shrink-0" />
                                <span>ปักหมุดโปรเจกต์</span>
                            </motion.button>

                            {/* Edit Pins Toggle */}
                            <AnimatePresence initial={false}>
                                {pinnedProjects.length > 0 && (
                                    <motion.div
                                        key="edit-pins-wrap"
                                        initial={{ width: 0, opacity: 0, marginLeft: 0 }}
                                        animate={{ width: 'auto', opacity: 1, marginLeft: 6 }}
                                        exit={{ width: 0, opacity: 0, marginLeft: 0 }}
                                        transition={PROJECT_CAL_SPRING}
                                        className="overflow-hidden shrink-0"
                                    >
                                        <motion.button
                                            type="button"
                                            whileTap={TACTILE_TAP}
                                            onClick={() => setIsEditPinsMode((prev) => !prev)}
                                            title={
                                                isEditPinsMode
                                                    ? 'เสร็จสิ้นการจัดการหมุด'
                                                    : 'จัดระเบียบหรือถอนหมุดโปรเจกต์'
                                            }
                                            className={`h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 border focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 ${
                                                isEditPinsMode
                                                    ? 'bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-200/80'
                                                    : 'bg-white/85 text-slate-500 border-pink-200/70 hover:text-slate-800 hover:bg-rose-50/60'
                                            }`}
                                        >
                                            <Pin className="w-3 h-3 shrink-0" />
                                            <span>{isEditPinsMode ? 'เสร็จสิ้น' : 'จัดหมุด'}</span>
                                        </motion.button>
                                    </motion.div>
                                )}
                            </AnimatePresence>

                            {/* 5-Second Inline Undo Unpin Toast Chip */}
                            <AnimatePresence initial={false}>
                                {recentlyUnpinned && (
                                    <motion.div
                                        key="undo-unpin-chip"
                                        initial={{ width: 0, opacity: 0, marginLeft: 0, scale: 0.94 }}
                                        animate={{ width: 'auto', opacity: 1, marginLeft: 6, scale: 1 }}
                                        exit={{ width: 0, opacity: 0, marginLeft: 0, scale: 0.94 }}
                                        transition={PROJECT_CAL_SPRING}
                                        className="overflow-hidden shrink-0"
                                    >
                                        <div className="h-8 flex items-center gap-2 px-2.5 rounded-xl bg-slate-800 text-white text-[11px] font-semibold shrink-0 shadow-sm whitespace-nowrap">
                                            <span className="truncate max-w-[140px]">
                                                ถอนหมุด "{recentlyUnpinned.name}" แล้ว
                                            </span>
                                            <motion.button
                                                type="button"
                                                whileTap={TACTILE_TAP}
                                                onClick={handleUndoUnpin}
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-300 hover:bg-amber-200 text-slate-900 font-bold"
                                            >
                                                <RotateCcw className="w-3 h-3" />
                                                <span>เลิกทำ</span>
                                            </motion.button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (undoTimerRef.current) {
                                                        clearTimeout(undoTimerRef.current);
                                                    }
                                                    setRecentlyUnpinned(null);
                                                }}
                                                aria-label="ปิดการแจ้งเตือนเลิกทำ"
                                                className="text-slate-400 hover:text-white p-0.5"
                                            >
                                                <X className="w-3 h-3" />
                                            </button>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        {/* Right: Quick Focus Toggles & Zero-Jitter Clear Button */}
                        <div className="flex items-center gap-0 shrink-0">
                            <motion.button
                                type="button"
                                whileTap={TACTILE_TAP}
                                onClick={onToggleUrgentOnly}
                                aria-pressed={urgentOnly}
                                title="กรองเฉพาะขั้นตอนงานระดับด่วนมาก"
                                className={`h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 ${
                                    urgentOnly
                                        ? 'bg-orange-100/90 border-orange-300 text-orange-950'
                                        : 'bg-white/95 border-pink-200/75 text-slate-600 hover:bg-orange-50/70 hover:text-orange-800'
                                }`}
                            >
                                <Flame
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                        urgentOnly ? 'text-orange-600' : 'text-orange-400'
                                    }`}
                                />
                                <span>งานด่วน</span>
                            </motion.button>

                            <motion.button
                                type="button"
                                whileTap={TACTILE_TAP}
                                onClick={onToggleShowCompleted}
                                aria-pressed={showCompleted}
                                title={
                                    showCompleted
                                        ? 'ซ่อนขั้นตอนงานที่เสร็จแล้ว'
                                        : 'แสดงขั้นตอนงานที่เสร็จแล้ว'
                                }
                                className={`ml-1.5 h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 ${
                                    showCompleted
                                        ? 'bg-teal-100/90 border-teal-300 text-teal-950'
                                        : 'bg-white/95 border-pink-200/75 text-slate-600 hover:bg-teal-50/70 hover:text-teal-800'
                                }`}
                            >
                                <CheckCircle2
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                        showCompleted ? 'text-teal-600' : 'text-teal-500'
                                    }`}
                                />
                                <span>งานที่เสร็จแล้ว</span>
                            </motion.button>

                            <AnimatePresence initial={false}>
                                {hasActiveFilters && (
                                    <motion.div
                                        key="secondary-clear-filters"
                                        initial={{ width: 0, opacity: 0, marginLeft: 0 }}
                                        animate={{ width: 'auto', opacity: 1, marginLeft: 6 }}
                                        exit={{ width: 0, opacity: 0, marginLeft: 0 }}
                                        transition={PROJECT_CAL_SPRING}
                                        className="overflow-hidden shrink-0"
                                    >
                                        <motion.button
                                            type="button"
                                            whileTap={TACTILE_TAP}
                                            onClick={onResetAllFilters}
                                            className="h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 border border-rose-200 bg-rose-50/80 text-rose-700 hover:bg-rose-100/80 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                                        >
                                            <FilterX className="w-3.5 h-3.5 shrink-0" />
                                            <span>ล้างตัวกรอง</span>
                                        </motion.button>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default ProjectSecondaryHeader;
