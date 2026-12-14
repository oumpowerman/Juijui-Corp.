import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
    FolderKanban,
    Search,
    Plus,
    Loader2,
    RotateCcw,
    AlertCircle,
    X,
    LayoutGrid,
    List,
} from 'lucide-react';
import { Task, User } from '../../../types';
import { Project, ProjectCategoryOption, ProjectStatus } from '../../../types/project';
import { PROJECT_STATUS_LIST } from '../../../constants/projectConstants';
import FilterDropdown from '../../common/FilterDropdown';
import BaseModal from '../../ui/BaseModal';
import { PROJECT_CAL_SPRING } from '../motion/projectCalendarMotion';
import ProjectDirectoryCard, {
    ProjectDirectoryGhostCard,
    type DirectoryViewMode,
} from './ProjectDirectoryCard';

interface ProjectDirectoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    projects: Project[];
    allProjectTasks: Task[];
    totalCount: number;
    hasMore: boolean;
    isLoading: boolean;
    isLoadingMore: boolean;
    error: string | null;
    categories: ProjectCategoryOption[];
    users: User[];
    taskCountByProject: Map<string, number>;
    searchQuery: string;
    categoryFilter: string;
    statusFilter: ProjectStatus | 'ALL';
    includeArchived: boolean;
    onSearchChange: (q: string) => void;
    onCategoryFilterChange: (cat: string) => void;
    onStatusFilterChange: (st: ProjectStatus | 'ALL') => void;
    onIncludeArchivedChange: (val: boolean) => void;
    onLoadMore: () => void;
    onRetry: () => void;
    onCreateProject: () => void;
    onEditProject: (project: Project) => void;
    onOpenProjectWorkspace: (project: Project) => void;
    onTogglePin: (project: Project) => void;
    onArchiveProject: (project: Project) => void;
    onFilterSingleProject: (projectId: string) => void;
}

interface SummaryTileConfig {
    key: ProjectStatus | 'ALL';
    label: string;
    count: number;
    dotClass: string;
    activeClass: string;
}

export const ProjectDirectoryModal: React.FC<ProjectDirectoryModalProps> = ({
    isOpen,
    onClose,
    projects,
    allProjectTasks,
    totalCount,
    hasMore,
    isLoading,
    isLoadingMore,
    error,
    categories,
    users,
    taskCountByProject,
    searchQuery,
    categoryFilter,
    statusFilter,
    includeArchived,
    onSearchChange,
    onCategoryFilterChange,
    onStatusFilterChange,
    onIncludeArchivedChange,
    onLoadMore,
    onRetry,
    onCreateProject,
    onEditProject,
    onOpenProjectWorkspace,
    onTogglePin,
    onArchiveProject,
    onFilterSingleProject,
}) => {
    const [localSearch, setLocalSearch] = useState(searchQuery);
    const [viewMode, setViewMode] = useState<DirectoryViewMode>('GRID');

    useEffect(() => {
        setLocalSearch(searchQuery);
    }, [searchQuery]);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (localSearch !== searchQuery) {
                onSearchChange(localSearch);
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [localSearch, onSearchChange, searchQuery]);

    const categoryLabelMap = useMemo(() => {
        const map = new Map<string, string>();
        categories.forEach((c) => map.set(c.key, c.label));
        return map;
    }, [categories]);

    const userMap = useMemo(() => {
        const map = new Map<string, User>();
        users.forEach((u) => map.set(u.id, u));
        return map;
    }, [users]);

    const tasksByProjectId = useMemo(() => {
        const map = new Map<string, Task[]>();
        allProjectTasks.forEach((task) => {
            if (!task.projectId) return;
            const list = map.get(task.projectId) || [];
            list.push(task);
            map.set(task.projectId, list);
        });
        return map;
    }, [allProjectTasks]);

    const summaryStats = useMemo(() => {
        let planning = 0;
        let active = 0;
        let completed = 0;
        let pinned = 0;
        projects.forEach((p) => {
            if (p.status === 'PLANNING') planning += 1;
            else if (p.status === 'ACTIVE') active += 1;
            else if (p.status === 'COMPLETED') completed += 1;
            if (p.isPinned) pinned += 1;
        });
        return {
            total: statusFilter === 'ALL' ? totalCount : projects.length,
            planning,
            active,
            completed,
            pinned,
        };
    }, [projects, statusFilter, totalCount]);

    const summaryTiles: readonly SummaryTileConfig[] = [
        {
            key: 'ALL',
            label: 'ทั้งหมด',
            count: totalCount,
            dotClass: 'bg-rose-400',
            activeClass: 'border-rose-300 bg-rose-50/90 text-rose-950 ring-1 ring-rose-200',
        },
        {
            key: 'PLANNING',
            label: 'กำลังวางแผน',
            count: summaryStats.planning,
            dotClass: 'bg-sky-400',
            activeClass: 'border-sky-300 bg-sky-50/90 text-sky-950 ring-1 ring-sky-200',
        },
        {
            key: 'ACTIVE',
            label: 'กำลังดำเนินการ',
            count: summaryStats.active,
            dotClass: 'bg-emerald-400',
            activeClass: 'border-emerald-300 bg-emerald-50/90 text-emerald-950 ring-1 ring-emerald-200',
        },
        {
            key: 'COMPLETED',
            label: 'เสร็จสิ้นแล้ว',
            count: summaryStats.completed,
            dotClass: 'bg-violet-400',
            activeClass: 'border-violet-300 bg-violet-50/90 text-violet-950 ring-1 ring-violet-200',
        },
    ];

    const hasActiveFilters =
        Boolean(localSearch.trim()) ||
        categoryFilter !== 'ALL' ||
        statusFilter !== 'ALL' ||
        includeArchived;

    const handleResetFilters = () => {
        setLocalSearch('');
        onSearchChange('');
        onCategoryFilterChange('ALL');
        onStatusFilterChange('ALL');
        onIncludeArchivedChange(false);
    };

    const handleTileClick = (key: ProjectStatus | 'ALL') => {
        if (key === statusFilter && key !== 'ALL') {
            onStatusFilterChange('ALL');
            return;
        }
        onStatusFilterChange(key);
    };

    return (
        <BaseModal
            isOpen={isOpen}
            onClose={onClose}
            size="4xl"
            tone="pastel"
            fixedHeight
            title="จัดการโปรเจกต์ทั้งหมด"
            subtitle={`ทั้งหมด ${totalCount} โปรเจกต์ในพื้นที่ทำงาน`}
            headerIcon={
                <div className="w-8 h-8 rounded-xl bg-white/90 border border-pink-200/80 text-rose-500 flex items-center justify-center shadow-2xs">
                    <FolderKanban className="w-4 h-4" />
                </div>
            }
            headerActions={
                <button
                    type="button"
                    onClick={onCreateProject}
                    className="h-[34px] px-3 rounded-xl bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 hover:from-rose-300/90 hover:to-violet-300/90 text-rose-950 border border-rose-300/75 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                    <Plus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">สร้างโปรเจกต์</span>
                    <span className="sm:hidden">สร้าง</span>
                </button>
            }
            subHeader={
                <div className="space-y-2.5">
                    {/* Interactive Portfolio Summary Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {summaryTiles.map((tile) => {
                            const active = statusFilter === tile.key;
                            return (
                                <button
                                    key={tile.key}
                                    type="button"
                                    onClick={() => handleTileClick(tile.key)}
                                    className={`px-3 py-2 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                                        active
                                            ? tile.activeClass
                                            : 'border-pink-100/90 bg-white hover:bg-rose-50/40 text-slate-600'
                                    }`}
                                >
                                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold truncate">
                                        <span className={`w-2 h-2 rounded-full shrink-0 ${tile.dotClass}`} />
                                        <span className="truncate">{tile.label}</span>
                                    </span>
                                    <span className="text-sm font-bold tabular-nums shrink-0">
                                        {tile.count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Search, Filters & View Switcher */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <div className="relative flex-1 min-w-0">
                            <Search className="w-3.5 h-3.5 text-rose-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={localSearch}
                                onChange={(e) => setLocalSearch(e.target.value)}
                                placeholder="ค้นหาชื่อหรือรหัสโปรเจกต์..."
                                className="w-full pl-8 pr-8 py-2 text-xs font-medium bg-white border border-pink-200/80 rounded-xl text-slate-800 focus:outline-none focus:border-violet-400"
                            />
                            {localSearch && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setLocalSearch('');
                                        onSearchChange('');
                                    }}
                                    aria-label="ล้างคำค้นหา"
                                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-rose-600"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                            <div className="flex-1 sm:flex-none sm:w-40">
                                <FilterDropdown
                                    label="ทุกหมวดหมู่"
                                    value={categoryFilter}
                                    onChange={onCategoryFilterChange}
                                    options={categories.map((cat) => ({
                                        key: cat.key,
                                        label: cat.label,
                                    }))}
                                    showAllOption
                                    clearable
                                    searchable={false}
                                    usePortal
                                    portalZIndexClass="z-[70]"
                                    size="sm"
                                    accent="pastel"
                                    panelWidthClass="w-52"
                                />
                            </div>

                            <div className="flex-1 sm:flex-none sm:w-36">
                                <FilterDropdown
                                    label="ทุกสถานะ"
                                    value={statusFilter}
                                    onChange={(val) =>
                                        onStatusFilterChange(val as ProjectStatus | 'ALL')
                                    }
                                    options={PROJECT_STATUS_LIST.map((st) => ({
                                        key: st.key,
                                        label: st.label,
                                        icon: (
                                            <span
                                                className={`w-2 h-2 rounded-full ${st.dotClass}`}
                                            />
                                        ),
                                    }))}
                                    showAllOption
                                    clearable
                                    searchable={false}
                                    usePortal
                                    portalZIndexClass="z-[70]"
                                    size="sm"
                                    accent="pastel"
                                    panelWidthClass="w-52"
                                />
                            </div>

                            {/* Grid / List View Mode Switcher */}
                            <div className="inline-flex items-center p-0.5 rounded-xl border border-pink-200/80 bg-white shrink-0">
                                {(
                                    [
                                        { key: 'GRID', label: 'การ์ด', icon: LayoutGrid },
                                        { key: 'LIST', label: 'รายการ', icon: List },
                                    ] as const
                                ).map((mode) => {
                                    const Icon = mode.icon;
                                    const active = viewMode === mode.key;
                                    return (
                                        <button
                                            key={mode.key}
                                            type="button"
                                            onClick={() => setViewMode(mode.key)}
                                            aria-label={`แสดงแบบ${mode.label}`}
                                            className={`relative px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 ${
                                                active
                                                    ? 'text-rose-950'
                                                    : 'text-slate-500 hover:text-slate-700'
                                            }`}
                                        >
                                            {active && (
                                                <motion.span
                                                    layoutId="project-dir-view-pill"
                                                    transition={PROJECT_CAL_SPRING}
                                                    className="absolute inset-0 rounded-lg bg-pink-100/90 border border-pink-200/80"
                                                />
                                            )}
                                            <Icon className="relative z-10 w-3.5 h-3.5" />
                                            <span className="relative z-10 hidden md:inline">
                                                {mode.label}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={includeArchived}
                                onChange={(e) => onIncludeArchivedChange(e.target.checked)}
                                className="rounded border-pink-300 text-pink-500 focus:ring-pink-400"
                            />
                            แสดงโปรเจกต์ที่จัดเก็บแล้ว (Archived)
                        </label>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={handleResetFilters}
                                className="text-[11px] font-semibold text-violet-700 hover:text-violet-900 inline-flex items-center gap-1 transition-colors"
                            >
                                <RotateCcw className="w-3 h-3" />
                                ล้างตัวกรองทั้งหมด
                            </button>
                        )}
                    </div>
                </div>
            }
            bodyClassName="px-4 sm:px-5 py-4 bg-rose-50/15 flex flex-col"
            footer={
                <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-slate-500 truncate tabular-nums">
                        แสดง {projects.length} จาก {totalCount} โปรเจกต์
                        {summaryStats.pinned > 0 ? ` · ปักหมุด ${summaryStats.pinned}` : ''}
                    </span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl border border-pink-200 bg-white hover:bg-rose-50 text-slate-700 font-semibold transition-colors shrink-0"
                    >
                        ปิดหน้าต่าง
                    </button>
                </div>
            }
        >
            <div className="flex-1 flex flex-col min-h-full">
                {error ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 p-6 rounded-2xl border border-rose-200/80 bg-white">
                        <AlertCircle className="w-8 h-8 text-rose-500" />
                        <p className="text-xs sm:text-sm font-semibold text-slate-700">{error}</p>
                        <button
                            type="button"
                            onClick={onRetry}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-violet-800 bg-violet-100 hover:bg-violet-200 rounded-xl transition-colors"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            ลองใหม่
                        </button>
                    </div>
                ) : isLoading ? (
                    viewMode === 'GRID' ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                            {Array.from({ length: 4 }).map((_, idx) => (
                                <div
                                    key={idx}
                                    className="h-[212px] p-4 rounded-2xl border border-pink-100 bg-white animate-pulse flex flex-col justify-between"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-rose-100/80" />
                                        <div className="flex-1 space-y-2">
                                            <div className="h-3.5 w-2/3 bg-rose-100/80 rounded" />
                                            <div className="h-2.5 w-1/2 bg-slate-100 rounded" />
                                        </div>
                                    </div>
                                    <div className="h-2 w-full bg-rose-50 rounded-full" />
                                    <div className="grid grid-cols-3 gap-2">
                                        <div className="h-10 bg-rose-50/70 rounded-xl" />
                                        <div className="h-10 bg-rose-50/70 rounded-xl" />
                                        <div className="h-10 bg-rose-50/70 rounded-xl" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {Array.from({ length: 5 }).map((_, idx) => (
                                <div
                                    key={idx}
                                    className="h-16 p-3 rounded-2xl border border-pink-100 bg-white animate-pulse flex items-center gap-3"
                                >
                                    <div className="w-8 h-8 rounded-xl bg-rose-100/80" />
                                    <div className="flex-1 space-y-1.5">
                                        <div className="h-3.5 w-1/2 bg-rose-100/80 rounded" />
                                        <div className="h-2.5 w-1/3 bg-slate-100 rounded" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    )
                ) : projects.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center gap-3.5 p-6 rounded-2xl border border-dashed border-pink-200/90 bg-white/85">
                        <div className="w-12 h-12 rounded-2xl bg-pink-50 border border-pink-200/70 text-pink-400 flex items-center justify-center">
                            <FolderKanban className="w-6 h-6" />
                        </div>
                        <div className="space-y-1 max-w-sm">
                            <p className="text-sm font-bold text-slate-800">
                                {hasActiveFilters
                                    ? 'ไม่พบโปรเจกต์ที่ตรงกับตัวกรอง'
                                    : 'ยังไม่มีโปรเจกต์ในพื้นที่ทำงานนี้'}
                            </p>
                            <p className="text-xs text-slate-500">
                                {hasActiveFilters
                                    ? 'ลองล้างตัวกรองเพื่อดูโปรเจกต์ทั้งหมด หรือสร้างโปรเจกต์ใหม่ได้เลย'
                                    : 'เริ่มต้นสร้างโปรเจกต์แรกของคุณพร้อมเฟสงานและเช็กลิสต์สำเร็จรูป'}
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                            {hasActiveFilters && (
                                <button
                                    type="button"
                                    onClick={handleResetFilters}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-rose-50 border border-pink-200 rounded-xl transition-colors"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    ล้างตัวกรอง
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={onCreateProject}
                                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-rose-950 bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 hover:from-rose-300/90 hover:to-violet-300/90 border border-rose-300/75 rounded-xl"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                สร้างโปรเจกต์ใหม่
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-3.5">
                        <div
                            className={
                                viewMode === 'GRID'
                                    ? 'grid grid-cols-1 md:grid-cols-2 gap-3.5'
                                    : 'space-y-2'
                            }
                        >
                            {projects.map((project) => (
                                <ProjectDirectoryCard
                                    key={project.id}
                                    project={project}
                                    viewMode={viewMode}
                                    categoryLabel={
                                        categoryLabelMap.get(project.category) || project.category
                                    }
                                    owner={
                                        project.ownerId ? userMap.get(project.ownerId) : undefined
                                    }
                                    projectTasks={tasksByProjectId.get(project.id) || []}
                                    monthTaskCount={taskCountByProject.get(project.id) || 0}
                                    onOpenWorkspace={(target) => {
                                        onClose();
                                        onOpenProjectWorkspace(target);
                                    }}
                                    onFilterSingleProject={(projectId) => {
                                        onFilterSingleProject(projectId);
                                        onClose();
                                    }}
                                    onTogglePin={onTogglePin}
                                    onEditProject={onEditProject}
                                    onArchiveProject={onArchiveProject}
                                />
                            ))}

                            {/* Airy Ghost Card keeps 1-project / odd-count grids visually balanced */}
                            {viewMode === 'GRID' && (
                                <ProjectDirectoryGhostCard onCreateProject={onCreateProject} />
                            )}
                        </div>

                        {viewMode === 'LIST' && projects.length <= 2 && (
                            <button
                                type="button"
                                onClick={onCreateProject}
                                className="w-full py-4 rounded-2xl border-2 border-dashed border-pink-200/80 hover:border-pink-300 bg-rose-50/15 hover:bg-rose-50/45 text-xs font-bold text-rose-800 inline-flex items-center justify-center gap-1.5 transition-colors"
                            >
                                <Plus className="w-4 h-4" />
                                สร้างโปรเจกต์ใหม่เพิ่มในพื้นที่ทำงาน
                            </button>
                        )}

                        {hasMore && (
                            <div className="pt-1">
                                <button
                                    type="button"
                                    onClick={onLoadMore}
                                    disabled={isLoadingMore}
                                    className="w-full py-2.5 text-xs font-semibold text-violet-800 bg-violet-50 hover:bg-violet-100 border border-violet-200/70 rounded-xl flex items-center justify-center gap-1.5 tabular-nums disabled:opacity-60 transition-colors"
                                >
                                    {isLoadingMore ? (
                                        <>
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            กำลังโหลด...
                                        </>
                                    ) : (
                                        <>โหลดเพิ่มเติม ({projects.length} / {totalCount})</>
                                    )}
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </BaseModal>
    );
};

export default ProjectDirectoryModal;
