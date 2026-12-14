import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Search,
    X,
    Flame,
    CheckCircle2,
    FilterX,
    FolderKanban,
    Users,
    ListTodo,
    Plus,
    EyeOff,
    Compass,
    Clapperboard,
} from 'lucide-react';
import { MasterOption, ProjectWorkstream, User } from '../../types';
import { Project } from '../../types/project';
import { useProjectCatalog } from '../../hooks/useProjectCatalog';
import BaseModal from '../ui/BaseModal';
import ProjectUnifiedFilterList, { type ProjectFilterTab } from './ProjectUnifiedFilterList';
import {
    PROJECT_CAL_SPRING,
    PROJECT_CAL_POPOVER_TRANSITION,
    TACTILE_TAP,
} from './motion/projectCalendarMotion';

const TAB_ORDER: Record<ProjectFilterTab, number> = {
    PROJECTS: 0,
    WORKSTREAMS: 1,
    ASSIGNEES: 2,
    STATUSES: 3,
};

interface ProjectUnifiedFilterPopoverProps {
    isOpen: boolean;
    onClose: () => void;
    anchorRef: React.RefObject<HTMLButtonElement | null>;
    projects: Project[];
    pinnedProjects: Project[];
    projectById: Map<string, Project>;
    hasMoreProjects: boolean;
    isLoadingMoreProjects: boolean;
    users: User[];
    currentUser: User;
    masterOptions: MasterOption[];
    selectedProjectIds: string[];
    selectedWorkstreams: ProjectWorkstream[];
    selectedAssigneeIds: string[];
    selectedTaskStatuses: string[];
    includeContentTasks: boolean;
    urgentOnly: boolean;
    showCompleted: boolean;
    hideEmptyProjects: boolean;
    taskCountByProject: Map<string, number>;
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
}

const FALLBACK_TASK_STATUSES: readonly { key: string; label: string }[] = [
    { key: 'TODO', label: 'รอดำเนินการ' },
    { key: 'DOING', label: 'กำลังทำ' },
    { key: 'WAITING', label: 'รอตรวจ / รออนุมัติ' },
    { key: 'DONE', label: 'เสร็จสิ้น' },
];

export const ProjectUnifiedFilterPopover: React.FC<ProjectUnifiedFilterPopoverProps> = ({
    isOpen,
    onClose,
    anchorRef,
    projects,
    pinnedProjects,
    projectById,
    hasMoreProjects,
    isLoadingMoreProjects,
    users,
    currentUser,
    masterOptions,
    selectedProjectIds,
    selectedWorkstreams,
    selectedAssigneeIds,
    selectedTaskStatuses,
    includeContentTasks,
    urgentOnly,
    showCompleted,
    hideEmptyProjects,
    taskCountByProject,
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
}) => {
    const [activeTab, setActiveTab] = useState<ProjectFilterTab>('PROJECTS');
    const [tabDirection, setTabDirection] = useState<number>(0);
    const [searchQuery, setSearchQuery] = useState('');
    const [isMobile, setIsMobile] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        return window.matchMedia('(max-width: 639px)').matches;
    });

    const panelRef = useRef<HTMLDivElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);

    const handleTabChange = (nextTab: ProjectFilterTab) => {
        if (nextTab === activeTab) return;
        setTabDirection(TAB_ORDER[nextTab] > TAB_ORDER[activeTab] ? 1 : -1);
        setActiveTab(nextTab);
        setSearchQuery('');
    };

    useEffect(() => {
        const mq = window.matchMedia('(max-width: 639px)');
        const update = () => setIsMobile(mq.matches);
        update();
        mq.addEventListener('change', update);
        return () => mq.removeEventListener('change', update);
    }, []);

    useEffect(() => {
        if (!isOpen) {
            setSearchQuery('');
            return;
        }
        const timer = setTimeout(() => searchInputRef.current?.focus(), 60);
        return () => clearTimeout(timer);
    }, [isOpen, activeTab]);

    useEffect(() => {
        if (!isOpen || isMobile) return;
        const handleClickOutside = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                panelRef.current &&
                !panelRef.current.contains(target) &&
                anchorRef.current &&
                !anchorRef.current.contains(target)
            ) {
                onClose();
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('mousedown', handleClickOutside);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [anchorRef, isMobile, isOpen, onClose]);

    const mergedProjects = useMemo(() => {
        const map = new Map<string, Project>();
        pinnedProjects.forEach((p) => map.set(p.id, p));
        projects.forEach((p) => map.set(p.id, p));
        selectedProjectIds.forEach((id) => {
            const found = projectById.get(id);
            if (found && !map.has(id)) map.set(id, found);
        });
        return Array.from(map.values());
    }, [pinnedProjects, projectById, projects, selectedProjectIds]);

    const filteredProjects = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return mergedProjects;
        return mergedProjects.filter(
            (p) =>
                p.name.toLowerCase().includes(q) ||
                (p.code || '').toLowerCase().includes(q)
        );
    }, [mergedProjects, searchQuery]);

    const { workstreams } = useProjectCatalog();

    const filteredWorkstreams = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return [...workstreams];
        return workstreams.filter(
            (ws) =>
                ws.label.toLowerCase().includes(q) || ws.shortLabel.toLowerCase().includes(q)
        );
    }, [searchQuery, workstreams]);

    const filteredUsers = useMemo(() => {
        const active = users.filter((u) => u.isActive !== false);
        const sorted = [...active].sort((a, b) => {
            if (a.id === currentUser.id) return -1;
            if (b.id === currentUser.id) return 1;
            return a.name.localeCompare(b.name, 'th');
        });
        const q = searchQuery.trim().toLowerCase();
        if (!q) return sorted;
        return sorted.filter(
            (u) =>
                u.name.toLowerCase().includes(q) ||
                (u.position || '').toLowerCase().includes(q)
        );
    }, [currentUser.id, searchQuery, users]);

    const taskStatuses = useMemo(() => {
        const fromMaster = masterOptions
            .filter((o) => o.type === 'TASK_STATUS' && o.isActive)
            .sort((a, b) => a.sortOrder - b.sortOrder);

        const list =
            fromMaster.length > 0
                ? fromMaster.map((o) => ({
                      key: o.key,
                      label: o.label.replace(/^\d+\s*/, ''),
                  }))
                : [...FALLBACK_TASK_STATUSES];

        const q = searchQuery.trim().toLowerCase();
        if (!q) return list;
        return list.filter((s) => s.label.toLowerCase().includes(q) || s.key.toLowerCase().includes(q));
    }, [masterOptions, searchQuery]);

    const toggleId = <T extends string>(list: T[], id: T, setter: (next: T[]) => void) => {
        setter(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
    };

    const totalActiveCount =
        selectedProjectIds.length +
        selectedWorkstreams.length +
        selectedAssigneeIds.length +
        selectedTaskStatuses.length +
        (urgentOnly ? 1 : 0) +
        (showCompleted ? 1 : 0) +
        (!includeContentTasks ? 1 : 0);

    const tabs: { key: ProjectFilterTab; label: string; count: number; icon: React.ReactNode }[] = [
        {
            key: 'PROJECTS',
            label: 'โปรเจกต์',
            count: selectedProjectIds.length,
            icon: <FolderKanban className="w-3.5 h-3.5 shrink-0" />,
        },
        {
            key: 'WORKSTREAMS',
            label: 'สายงาน',
            count: selectedWorkstreams.length,
            icon: <Compass className="w-3.5 h-3.5 shrink-0" />,
        },
        {
            key: 'ASSIGNEES',
            label: 'ทีม',
            count: selectedAssigneeIds.length,
            icon: <Users className="w-3.5 h-3.5 shrink-0" />,
        },
        {
            key: 'STATUSES',
            label: 'สถานะ',
            count: selectedTaskStatuses.length,
            icon: <ListTodo className="w-3.5 h-3.5 shrink-0" />,
        },
    ];

    const panelBody = (
        <div className="flex flex-col min-h-0">
            {/* Section Tabs */}
            <div className="px-3 pt-2.5 pb-2 border-b border-pink-100/80 bg-gradient-to-r from-rose-50/45 via-white to-sky-50/45">
                <div className="relative grid grid-cols-4 gap-1 p-0.5 rounded-xl bg-rose-50/60 border border-pink-100">
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => handleTabChange(tab.key)}
                                className={`relative py-1.5 px-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 ${
                                    isActive
                                        ? 'text-rose-950'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                {isActive && (
                                    <motion.span
                                        layoutId="project-unified-filter-tab-pill"
                                        transition={PROJECT_CAL_SPRING}
                                        className="absolute inset-0 rounded-lg bg-white shadow-2xs border border-pink-200/80"
                                        aria-hidden="true"
                                    />
                                )}
                                <span className="relative z-10 inline-flex items-center gap-1 min-w-0">
                                    {tab.icon}
                                    <span className="truncate">{tab.label}</span>
                                    {tab.count > 0 && (
                                        <span className="px-1 py-0.2 rounded bg-rose-100 text-rose-800 text-[10px] font-bold tabular-nums">
                                            {tab.count}
                                        </span>
                                    )}
                                </span>
                            </button>
                        );
                    })}
                </div>

                {/* Contextual Search */}
                <div className="relative mt-2">
                    <Search className="w-3.5 h-3.5 text-rose-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        ref={searchInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={
                            activeTab === 'PROJECTS'
                                ? 'ค้นหาชื่อหรือรหัสโปรเจกต์...'
                                : activeTab === 'WORKSTREAMS'
                                  ? 'ค้นหาสายงาน เช่น Design, QA, Dev...'
                                  : activeTab === 'ASSIGNEES'
                                    ? 'ค้นหาชื่อหรือตำแหน่งสมาชิก...'
                                    : 'ค้นหาสถานะงาน...'
                        }
                        className="w-full pl-8 pr-7 py-1.5 rounded-xl text-xs bg-white border border-pink-200/80 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-violet-400"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="ล้างคำค้นหา"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600 p-0.5"
                        >
                            <X className="w-3 h-3" />
                        </button>
                    )}
                </div>

                {/* Count & Quick Clear */}
                <div className="flex items-center justify-between gap-2 mt-2">
                    <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                        {activeTab === 'PROJECTS'
                            ? `${filteredProjects.length} โปรเจกต์`
                            : activeTab === 'WORKSTREAMS'
                              ? `${filteredWorkstreams.length} สายงาน`
                              : activeTab === 'ASSIGNEES'
                                ? `${filteredUsers.length} สมาชิก`
                                : `${taskStatuses.length} สถานะ`}
                    </span>
                    <div className="flex items-center gap-2">
                        {activeTab === 'PROJECTS' && (
                            <>
                                <button
                                    type="button"
                                    onClick={() =>
                                        onSelectProjects(
                                            Array.from(
                                                new Set([
                                                    ...selectedProjectIds,
                                                    ...filteredProjects.map((p) => p.id),
                                                ])
                                            )
                                        )
                                    }
                                    className="text-[11px] font-semibold text-violet-700 hover:text-violet-900"
                                >
                                    เลือกทั้งหมด
                                </button>
                                {selectedProjectIds.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => onSelectProjects([])}
                                        className="text-[11px] font-semibold text-rose-600 hover:text-rose-800"
                                    >
                                        ล้าง
                                    </button>
                                )}
                            </>
                        )}
                        {activeTab === 'WORKSTREAMS' && selectedWorkstreams.length > 0 && (
                            <button
                                type="button"
                                onClick={() => onSelectedWorkstreamsChange([])}
                                className="text-[11px] font-semibold text-rose-600 hover:text-rose-800"
                            >
                                ล้าง
                            </button>
                        )}
                        {activeTab === 'ASSIGNEES' && selectedAssigneeIds.length > 0 && (
                            <button
                                type="button"
                                onClick={() => onSelectedAssigneeIdsChange([])}
                                className="text-[11px] font-semibold text-rose-600 hover:text-rose-800"
                            >
                                ล้าง
                            </button>
                        )}
                        {activeTab === 'STATUSES' && selectedTaskStatuses.length > 0 && (
                            <button
                                type="button"
                                onClick={() => onSelectedTaskStatusesChange([])}
                                className="text-[11px] font-semibold text-rose-600 hover:text-rose-800"
                            >
                                ล้าง
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Scrollable Option List */}
            <ProjectUnifiedFilterList
                activeTab={activeTab}
                tabDirection={tabDirection}
                filteredProjects={filteredProjects}
                filteredWorkstreams={filteredWorkstreams}
                filteredUsers={filteredUsers}
                taskStatuses={taskStatuses}
                currentUserId={currentUser.id}
                selectedProjectIds={selectedProjectIds}
                selectedWorkstreams={selectedWorkstreams}
                selectedAssigneeIds={selectedAssigneeIds}
                selectedTaskStatuses={selectedTaskStatuses}
                taskCountByProject={taskCountByProject}
                hasMoreProjects={hasMoreProjects}
                isLoadingMoreProjects={isLoadingMoreProjects}
                onToggleProject={(id) => toggleId(selectedProjectIds, id, onSelectProjects)}
                onToggleWorkstream={(ws) =>
                    toggleId(selectedWorkstreams, ws, onSelectedWorkstreamsChange)
                }
                onToggleAssignee={(id) =>
                    toggleId(selectedAssigneeIds, id, onSelectedAssigneeIdsChange)
                }
                onToggleTaskStatus={(key) =>
                    toggleId(selectedTaskStatuses, key, onSelectedTaskStatusesChange)
                }
                onTogglePinProject={onTogglePinProject}
                onLoadMoreProjects={onLoadMoreProjects}
            />

            {/* Quick Switches (2x2 Grid) */}
            <div className="px-3 py-2 border-t border-pink-100/80 bg-rose-50/25 grid grid-cols-2 gap-1.5">
                <motion.button
                    type="button"
                    whileTap={TACTILE_TAP}
                    onClick={onToggleUrgentOnly}
                    aria-pressed={urgentOnly}
                    className={`py-1.5 px-2 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 ${
                        urgentOnly
                            ? 'bg-orange-100/90 border-orange-300 text-orange-950'
                            : 'bg-white border-pink-200/75 text-slate-600 hover:bg-orange-50/60'
                    }`}
                >
                    <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                    <span className="truncate">งานด่วนมาก</span>
                </motion.button>
                <motion.button
                    type="button"
                    whileTap={TACTILE_TAP}
                    onClick={onToggleShowCompleted}
                    aria-pressed={showCompleted}
                    className={`py-1.5 px-2 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 ${
                        showCompleted
                            ? 'bg-teal-100/90 border-teal-300 text-teal-950'
                            : 'bg-white border-pink-200/75 text-slate-600 hover:bg-teal-50/60'
                    }`}
                >
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                    <span className="truncate">งานที่เสร็จแล้ว</span>
                </motion.button>
                <motion.button
                    type="button"
                    whileTap={TACTILE_TAP}
                    onClick={onToggleIncludeContentTasks}
                    aria-pressed={includeContentTasks}
                    className={`py-1.5 px-2 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 ${
                        includeContentTasks
                            ? 'bg-violet-100/90 border-violet-300 text-violet-950'
                            : 'bg-white border-pink-200/75 text-slate-500 hover:bg-violet-50/60'
                    }`}
                >
                    <Clapperboard className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                    <span className="truncate">รวม Content/Ads</span>
                </motion.button>
                <motion.button
                    type="button"
                    whileTap={TACTILE_TAP}
                    onClick={onToggleHideEmptyProjects}
                    aria-pressed={hideEmptyProjects}
                    className={`py-1.5 px-2 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 ${
                        hideEmptyProjects
                            ? 'bg-sky-100/90 border-sky-300 text-sky-950'
                            : 'bg-white border-pink-200/75 text-slate-600 hover:bg-sky-50/60'
                    }`}
                >
                    <EyeOff className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <span className="truncate">ซ่อนโปรเจกต์ว่าง</span>
                </motion.button>
            </div>

            {/* Footer */}
            <div className="px-3 py-2.5 border-t border-pink-100/90 bg-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                    {totalActiveCount > 0 ? (
                        <button
                            type="button"
                            onClick={onResetAllFilters}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-800 whitespace-nowrap"
                        >
                            <FilterX className="w-3.5 h-3.5" />
                            <span>ล้างตัวกรอง ({totalActiveCount})</span>
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                onOpenCreateProject();
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 hover:text-violet-900 whitespace-nowrap"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>สร้างโปรเจกต์ใหม่</span>
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    <button
                        type="button"
                        onClick={() => {
                            onClose();
                            onOpenDirectory();
                        }}
                        className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-slate-600 hover:bg-rose-50/70 transition-colors"
                    >
                        จัดการทั้งหมด
                    </button>
                    <motion.button
                        type="button"
                        whileTap={TACTILE_TAP}
                        onClick={onClose}
                        className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 text-rose-950 border border-rose-300/75 text-[11px] font-bold"
                    >
                        เสร็จสิ้น
                    </motion.button>
                </div>
            </div>
        </div>
    );

    if (isMobile) {
        return (
            <BaseModal
                isOpen={isOpen}
                onClose={onClose}
                title="ตัวกรองปฏิทินโปรเจกต์"
                subtitle={totalActiveCount > 0 ? `กำลังใช้งาน ${totalActiveCount} เงื่อนไข` : 'กรองตามโปรเจกต์ สายงาน ทีม และสถานะ'}
                bodyClassName="p-0"
                size="md"
            >
                {panelBody}
            </BaseModal>
        );
    }

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    ref={panelRef}
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={PROJECT_CAL_POPOVER_TRANSITION}
                    className="absolute right-0 top-full mt-2 w-[386px] max-w-[92vw] rounded-2xl bg-white border border-pink-200/90 shadow-xl overflow-hidden z-40 origin-top-right"
                >
                    {panelBody}
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default ProjectUnifiedFilterPopover;
