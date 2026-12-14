import React, { useState, useRef, useEffect, useMemo } from 'react';
import { format, startOfWeek, endOfWeek } from 'date-fns';
import { th } from 'date-fns/locale';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ChevronLeft,
    ChevronRight,
    SlidersHorizontal,
    MoreHorizontal,
    Plus,
    FolderKanban,
    Maximize2,
    Minimize2,
    Check,
    Pin,
    Flame,
    CheckCircle2,
    CalendarDays,
} from 'lucide-react';
import { MasterOption, ProjectWorkstream, User } from '../../types';
import { Project } from '../../types/project';
import { PROJECT_THAI_MONTHS } from '../../constants/projectConstants';
import { ProjectCalendarViewType } from './hooks/useProjectCalendar';
import ProjectUnifiedFilterPopover from './ProjectUnifiedFilterPopover';
import DatePickerModal from '../ui/DatePickerModal';
import {
    CalendarNavDirection,
    PROJECT_CAL_SPRING,
    PROJECT_CAL_POPOVER_TRANSITION,
    PROJECT_CAL_EASE,
    periodTitleVariants,
    TACTILE_TAP,
    TACTILE_ICON_TAP,
} from './motion/projectCalendarMotion';

interface ProjectCalendarHeaderProps {
    currentDate: Date;
    navDirection: CalendarNavDirection;
    calendarViewType: ProjectCalendarViewType;
    isExpanded: boolean;
    isSecondaryBarOpen: boolean;
    visibleTaskCount: number;
    users: User[];
    currentUser: User;
    masterOptions: MasterOption[];
    // Projects hook data
    projects: Project[];
    pinnedProjects: Project[];
    projectById: Map<string, Project>;
    hasMoreProjects: boolean;
    isLoadingMoreProjects: boolean;
    // Filter state
    selectedProjectIds: string[];
    selectedWorkstreams: ProjectWorkstream[];
    selectedAssigneeIds: string[];
    selectedTaskStatuses: string[];
    includeContentTasks: boolean;
    urgentOnly: boolean;
    showCompleted: boolean;
    hideEmptyProjects: boolean;
    taskCountByProject: Map<string, number>;
    // Callbacks
    onPrevPeriod: () => void;
    onNextPeriod: () => void;
    onGoToToday: () => void;
    onJumpToDate: (date: Date) => void;
    onChangeViewType: (view: ProjectCalendarViewType) => void;
    onToggleExpanded: () => void;
    onToggleSecondaryBar: () => void;
    onSelectProjects: (ids: string[]) => void;
    onSelectedWorkstreamsChange: (workstreams: ProjectWorkstream[]) => void;
    onSelectedAssigneeIdsChange: (ids: string[]) => void;
    onSelectedTaskStatusesChange: (statuses: string[]) => void;
    onToggleIncludeContentTasks: () => void;
    onToggleUrgentOnly: () => void;
    onToggleShowCompleted: () => void;
    onToggleHideEmptyProjects: () => void;
    onTogglePinProject: (project: Project) => void;
    onLoadMoreProjects: () => void;
    onResetAllFilters: () => void;
    onOpenDirectory: () => void;
    onOpenCreateProject: () => void;
    onOpenCreateTask: () => void;
}

export const ProjectCalendarHeader: React.FC<ProjectCalendarHeaderProps> = ({
    currentDate,
    navDirection,
    calendarViewType,
    isExpanded,
    isSecondaryBarOpen,
    visibleTaskCount,
    users,
    currentUser,
    masterOptions,
    projects,
    pinnedProjects,
    projectById,
    hasMoreProjects,
    isLoadingMoreProjects,
    selectedProjectIds,
    selectedWorkstreams,
    selectedAssigneeIds,
    selectedTaskStatuses,
    includeContentTasks,
    urgentOnly,
    showCompleted,
    hideEmptyProjects,
    taskCountByProject,
    onPrevPeriod,
    onNextPeriod,
    onGoToToday,
    onJumpToDate,
    onChangeViewType,
    onToggleExpanded,
    onToggleSecondaryBar,
    onSelectProjects,
    onSelectedWorkstreamsChange,
    onSelectedAssigneeIdsChange,
    onSelectedTaskStatusesChange,
    onToggleIncludeContentTasks,
    onToggleUrgentOnly,
    onToggleShowCompleted,
    onToggleHideEmptyProjects,
    onTogglePinProject,
    onLoadMoreProjects,
    onResetAllFilters,
    onOpenDirectory,
    onOpenCreateProject,
    onOpenCreateTask,
}) => {
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

    const filterBtnRef = useRef<HTMLButtonElement>(null);
    const moreMenuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isMoreMenuOpen) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
                setIsMoreMenuOpen(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsMoreMenuOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isMoreMenuOpen]);

    const periodTitle = useMemo(() => {
        if (calendarViewType === 'WEEK') {
            const wStart = startOfWeek(currentDate, { weekStartsOn: 0 });
            const wEnd = endOfWeek(currentDate, { weekStartsOn: 0 });
            const buddhistYear = wEnd.getFullYear() + 543;
            return `${format(wStart, 'd MMM', { locale: th })} – ${format(wEnd, 'd MMM', { locale: th })} ${buddhistYear}`;
        }
        const monthName = PROJECT_THAI_MONTHS[currentDate.getMonth()] || '';
        const buddhistYear = currentDate.getFullYear() + 543;
        return `${monthName} ${buddhistYear}`;
    }, [calendarViewType, currentDate]);

    const activeFilterCount =
        selectedProjectIds.length +
        selectedWorkstreams.length +
        selectedAssigneeIds.length +
        selectedTaskStatuses.length +
        (urgentOnly ? 1 : 0) +
        (showCompleted ? 1 : 0) +
        (!includeContentTasks ? 1 : 0);

    const renderViewModeButtons = (compact = false) => {
        const modes: { key: ProjectCalendarViewType; label: string }[] = [
            { key: 'MONTH', label: 'เดือน' },
            { key: 'WEEK', label: 'สัปดาห์' },
            { key: 'LANES', label: 'แยกโปรเจกต์' },
        ];
        const pillLayoutId = compact
            ? 'project-cal-view-pill-mobile'
            : 'project-cal-view-pill-desktop';

        return (
            <div
                className={`relative inline-flex items-center p-0.5 bg-white/85 border border-pink-200/70 shrink-0 ${
                    compact ? 'rounded-lg' : 'rounded-xl'
                }`}
            >
                {modes.map((m) => {
                    const active = calendarViewType === m.key;
                    const activePillStyle =
                        m.key === 'WEEK'
                            ? 'bg-gradient-to-r from-sky-100 via-indigo-100 to-violet-100 border border-sky-200/80'
                            : m.key === 'LANES'
                              ? 'bg-gradient-to-r from-amber-100/90 via-rose-100 to-pink-100 border border-pink-200/80'
                              : 'bg-gradient-to-r from-rose-100 via-pink-100 to-violet-100 border border-pink-200/80';

                    const activeTextStyle =
                        m.key === 'WEEK' ? 'text-indigo-950' : 'text-rose-950';

                    return (
                        <button
                            key={m.key}
                            type="button"
                            onClick={() => onChangeViewType(m.key)}
                            aria-pressed={active}
                            className={`relative ${
                                compact
                                    ? 'px-2.5 py-1 text-[11px] rounded-md'
                                    : 'px-2.5 py-1 text-xs rounded-lg'
                            } font-semibold whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 ${
                                active ? activeTextStyle : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            {active && (
                                <motion.span
                                    layoutId={pillLayoutId}
                                    transition={PROJECT_CAL_SPRING}
                                    className={`absolute inset-0 ${
                                        compact ? 'rounded-md' : 'rounded-lg'
                                    } ${activePillStyle}`}
                                    aria-hidden="true"
                                />
                            )}
                            <span className="relative z-10">{m.label}</span>
                        </button>
                    );
                })}
            </div>
        );
    };

    return (
        <header className="relative shrink-0 bg-gradient-to-r from-rose-50/95 via-sky-50/85 to-violet-50/95 border-b border-pink-100/90 z-40">
            {/* Minimal Single-Row Toolbar */}
            <div className="px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 min-w-0">
                {/* Left: Period Navigation, Locked-Width Animated Title, Sliding View Switcher & Quiet Count */}
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <div className="inline-flex items-center rounded-xl border border-pink-200/75 bg-white/95 overflow-hidden shrink-0">
                        <motion.button
                            type="button"
                            whileTap={TACTILE_ICON_TAP}
                            onClick={onPrevPeriod}
                            aria-label="ช่วงเวลาก่อนหน้า"
                            title="ก่อนหน้า"
                            className="min-w-[34px] min-h-[34px] flex items-center justify-center text-slate-600 hover:bg-rose-50/80 hover:text-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-300"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </motion.button>
                        <motion.button
                            type="button"
                            whileTap={TACTILE_TAP}
                            onClick={onGoToToday}
                            className="px-2.5 h-[34px] text-xs font-semibold text-slate-700 hover:bg-sky-50/80 hover:text-sky-800 border-x border-pink-100 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-300"
                        >
                            วันนี้
                        </motion.button>
                        <motion.button
                            type="button"
                            whileTap={TACTILE_ICON_TAP}
                            onClick={onNextPeriod}
                            aria-label="ช่วงเวลาถัดไป"
                            title="ถัดไป"
                            className="min-w-[34px] min-h-[34px] flex items-center justify-center text-slate-600 hover:bg-violet-50/80 hover:text-violet-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-300"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </motion.button>
                    </div>

                    {/* Zero-Warp Locked-Width Clickable Title Slot -> Opens DatePickerModal */}
                    <button
                        type="button"
                        onClick={() => setIsDatePickerOpen(true)}
                        title="คลิกเพื่อกระโดดไปยังวันที่ต้องการ"
                        aria-label={`เลือกวันที่บนปฏิทิน (${periodTitle})`}
                        className="relative grid grid-cols-1 grid-rows-1 items-center overflow-hidden px-2 py-1 rounded-xl hover:bg-white/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 min-w-0 md:shrink-0 transition-colors group"
                    >
                        {/* Invisible Sizer Layer: Reserves widest Thai week-range width on md+ */}
                        <span
                            aria-hidden="true"
                            className="hidden md:inline-flex items-center gap-1.5 col-start-1 row-start-1 text-sm sm:text-base font-bold tabular-nums whitespace-nowrap invisible select-none pointer-events-none"
                        >
                            <span>28 ธ.ค. – 31 ธ.ค. 2569</span>
                            <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                        </span>

                        <div className="col-start-1 row-start-1 relative min-w-0 flex items-center gap-1.5">
                            <AnimatePresence
                                mode="popLayout"
                                custom={navDirection}
                                initial={false}
                            >
                                <motion.h1
                                    key={periodTitle}
                                    custom={navDirection}
                                    variants={periodTitleVariants}
                                    initial="enter"
                                    animate="center"
                                    exit="exit"
                                    className="text-sm sm:text-base font-bold text-slate-800 group-hover:text-rose-800 truncate tabular-nums whitespace-nowrap"
                                >
                                    {periodTitle}
                                </motion.h1>
                            </AnimatePresence>
                            <CalendarDays className="w-3.5 h-3.5 text-rose-400 group-hover:text-rose-600 shrink-0 hidden sm:inline" />
                        </div>
                    </button>

                    <div className="hidden md:block shrink-0">{renderViewModeButtons(false)}</div>

                    <span className="hidden lg:inline text-xs font-medium text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                        · {visibleTaskCount} งาน
                    </span>
                </div>

                {/* Right: Minimal 4-Control Cluster */}
                <div className="flex items-center gap-1.5 shrink-0">
                    {/* 1. Unified Multi-Filter Button */}
                    <div className="relative">
                        <motion.button
                            ref={filterBtnRef}
                            type="button"
                            whileTap={TACTILE_TAP}
                            onClick={() => {
                                setIsMoreMenuOpen(false);
                                setIsFilterOpen((prev) => !prev);
                            }}
                            aria-expanded={isFilterOpen}
                            title="กรองโปรเจกต์ ผู้รับผิดชอบ และสถานะงาน"
                            className={`h-[34px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-0 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 ${
                                activeFilterCount > 0 || isFilterOpen
                                    ? 'bg-pink-100/90 border-pink-300 text-rose-950'
                                    : 'bg-white/95 border-pink-200/75 text-slate-700 hover:bg-rose-50/70'
                            }`}
                        >
                            <SlidersHorizontal className="w-3.5 h-3.5 text-rose-500 shrink-0 mr-1.5" />
                            <span>ตัวกรอง</span>
                            <AnimatePresence initial={false}>
                                {activeFilterCount > 0 && (
                                    <motion.span
                                        key="filter-count-badge"
                                        initial={{ width: 0, opacity: 0, marginLeft: 0, scale: 0.75 }}
                                        animate={{ width: 'auto', opacity: 1, marginLeft: 6, scale: 1 }}
                                        exit={{ width: 0, opacity: 0, marginLeft: 0, scale: 0.75 }}
                                        transition={PROJECT_CAL_SPRING}
                                        className="overflow-hidden inline-flex items-center"
                                    >
                                        <span className="px-1.5 py-0.2 rounded-md bg-white text-rose-800 border border-pink-200 text-[10px] font-bold tabular-nums">
                                            {activeFilterCount}
                                        </span>
                                    </motion.span>
                                )}
                            </AnimatePresence>
                        </motion.button>

                        <ProjectUnifiedFilterPopover
                            isOpen={isFilterOpen}
                            onClose={() => setIsFilterOpen(false)}
                            anchorRef={filterBtnRef}
                            projects={projects}
                            pinnedProjects={pinnedProjects}
                            projectById={projectById}
                            hasMoreProjects={hasMoreProjects}
                            isLoadingMoreProjects={isLoadingMoreProjects}
                            users={users}
                            currentUser={currentUser}
                            masterOptions={masterOptions}
                            selectedProjectIds={selectedProjectIds}
                            selectedWorkstreams={selectedWorkstreams}
                            selectedAssigneeIds={selectedAssigneeIds}
                            selectedTaskStatuses={selectedTaskStatuses}
                            includeContentTasks={includeContentTasks}
                            urgentOnly={urgentOnly}
                            showCompleted={showCompleted}
                            hideEmptyProjects={hideEmptyProjects}
                            taskCountByProject={taskCountByProject}
                            onSelectProjects={onSelectProjects}
                            onSelectedWorkstreamsChange={onSelectedWorkstreamsChange}
                            onSelectedAssigneeIdsChange={onSelectedAssigneeIdsChange}
                            onSelectedTaskStatusesChange={onSelectedTaskStatusesChange}
                            onToggleIncludeContentTasks={onToggleIncludeContentTasks}
                            onToggleUrgentOnly={onToggleUrgentOnly}
                            onToggleShowCompleted={onToggleShowCompleted}
                            onToggleHideEmptyProjects={onToggleHideEmptyProjects}
                            onTogglePinProject={onTogglePinProject}
                            onLoadMoreProjects={onLoadMoreProjects}
                            onResetAllFilters={onResetAllFilters}
                            onOpenDirectory={onOpenDirectory}
                            onOpenCreateProject={onOpenCreateProject}
                        />
                    </div>

                    {/* 2. Overflow More Menu (...) */}
                    <div className="relative" ref={moreMenuRef}>
                        <motion.button
                            type="button"
                            whileTap={TACTILE_ICON_TAP}
                            onClick={() => {
                                setIsFilterOpen(false);
                                setIsMoreMenuOpen((prev) => !prev);
                            }}
                            aria-expanded={isMoreMenuOpen}
                            aria-label="เมนูจัดการเพิ่มเติม"
                            title="จัดการโปรเจกต์ และตั้งค่าแถบแสดงผล"
                            className={`inline-flex min-w-[34px] min-h-[34px] items-center justify-center rounded-xl border focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 ${
                                isMoreMenuOpen
                                    ? 'bg-violet-100/90 border-violet-300 text-violet-950'
                                    : 'bg-white/95 border-pink-200/75 text-slate-600 hover:bg-violet-50/70 hover:text-violet-800'
                            }`}
                        >
                            <MoreHorizontal className="w-4 h-4" />
                        </motion.button>

                        <AnimatePresence>
                            {isMoreMenuOpen && (
                                <motion.div
                                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                                    transition={PROJECT_CAL_POPOVER_TRANSITION}
                                    className="absolute right-0 top-full mt-2 w-60 rounded-2xl bg-white border border-pink-200/90 shadow-xl p-1.5 z-40 origin-top-right"
                                >
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsMoreMenuOpen(false);
                                            onOpenDirectory();
                                        }}
                                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-rose-50/70 text-left transition-colors"
                                    >
                                        <FolderKanban className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                                        <span>จัดการโปรเจกต์ทั้งหมด</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsMoreMenuOpen(false);
                                            onOpenCreateProject();
                                        }}
                                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-rose-50/70 text-left transition-colors"
                                    >
                                        <Plus className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                        <span>สร้างโปรเจกต์ใหม่</span>
                                    </button>

                                    <div className="my-1 border-t border-pink-100/80" />

                                    <button
                                        type="button"
                                        onClick={() => {
                                            onToggleSecondaryBar();
                                            setIsMoreMenuOpen(false);
                                        }}
                                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-rose-50/70 text-left transition-colors"
                                    >
                                        <span className="inline-flex items-center gap-2.5">
                                            <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                            <span>แสดงแถบปักหมุด</span>
                                        </span>
                                        {isSecondaryBarOpen && (
                                            <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                        )}
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => {
                                            onToggleUrgentOnly();
                                            setIsMoreMenuOpen(false);
                                        }}
                                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-rose-50/70 text-left transition-colors"
                                    >
                                        <span className="inline-flex items-center gap-2.5">
                                            <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                                            <span>เฉพาะงานด่วนมาก</span>
                                        </span>
                                        {urgentOnly && (
                                            <Check className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                                        )}
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => {
                                            onToggleShowCompleted();
                                            setIsMoreMenuOpen(false);
                                        }}
                                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-rose-50/70 text-left transition-colors"
                                    >
                                        <span className="inline-flex items-center gap-2.5">
                                            <CheckCircle2 className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                                            <span>แสดงงานที่เสร็จแล้ว</span>
                                        </span>
                                        {showCompleted && (
                                            <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                                        )}
                                    </button>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>

                    {/* 3. Single Primary CTA */}
                    <motion.button
                        type="button"
                        whileTap={TACTILE_TAP}
                        onClick={onOpenCreateTask}
                        className="h-[34px] px-3 rounded-xl bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 hover:from-rose-300/90 hover:via-pink-300/85 hover:to-violet-300/90 text-rose-950 border border-rose-300/75 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                    >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span className="hidden sm:inline">เพิ่มขั้นตอนงาน</span>
                        <span className="sm:hidden">เพิ่มงาน</span>
                    </motion.button>

                    {/* 4. Focus / Fullscreen Toggle */}
                    <motion.button
                        type="button"
                        whileTap={TACTILE_ICON_TAP}
                        onClick={onToggleExpanded}
                        aria-label={isExpanded ? 'ออกจากโหมดขยายเต็มหน้าจอ' : 'ขยายเต็มหน้าจอ'}
                        aria-pressed={isExpanded}
                        title={
                            isExpanded
                                ? 'ย่อหน้าจอ (แสดงแถบเมนู)'
                                : 'ขยายเต็มหน้าจอ (ซ่อนแถบเมนูและเพิ่มความสูงช่อง)'
                        }
                        className={`inline-flex min-w-[34px] min-h-[34px] items-center justify-center rounded-xl border focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 ${
                            isExpanded
                                ? 'bg-sky-100/90 border-sky-300 text-sky-900 hover:bg-sky-200/80'
                                : 'border-pink-200/75 bg-white/95 text-slate-600 hover:bg-sky-50/70 hover:text-sky-700'
                        }`}
                    >
                        <AnimatePresence mode="wait" initial={false}>
                            <motion.span
                                key={isExpanded ? 'minimize' : 'maximize'}
                                initial={{ opacity: 0, rotate: -35, scale: 0.75 }}
                                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                                exit={{ opacity: 0, rotate: 35, scale: 0.75 }}
                                transition={{ duration: 0.14, ease: PROJECT_CAL_EASE }}
                                className="flex items-center justify-center"
                            >
                                {isExpanded ? (
                                    <Minimize2 className="w-3.5 h-3.5" />
                                ) : (
                                    <Maximize2 className="w-3.5 h-3.5" />
                                )}
                            </motion.span>
                        </AnimatePresence>
                    </motion.button>
                </div>
            </div>

            {/* Mobile View Switcher Sub-Row */}
            <div className="flex md:hidden items-center justify-between gap-2 px-3 pb-2">
                {renderViewModeButtons(true)}
                <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                    {visibleTaskCount} งาน
                </span>
            </div>

            <DatePickerModal
                isOpen={isDatePickerOpen}
                onClose={() => setIsDatePickerOpen(false)}
                selectedDate={currentDate}
                accent="pastel"
                title="กระโดดไปยังวันที่บนปฏิทิน"
                subtitle="เลือกวันที่เพื่อแสดงช่วงสัปดาห์หรือเดือนนั้นทันที"
                onSelect={(date) => {
                    onJumpToDate(date);
                    setIsDatePickerOpen(false);
                }}
            />
        </header>
    );
};

export default ProjectCalendarHeader;
