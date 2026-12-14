import React, { useState, useEffect, useMemo } from 'react';
import { format } from 'date-fns';
import { th } from 'date-fns/locale';
import {
    FolderKanban,
    Search,
    Plus,
    Pin,
    Edit3,
    Filter,
    Archive,
    ArchiveRestore,
    Loader2,
    RotateCcw,
    AlertCircle,
    X,
    LayoutDashboard,
} from 'lucide-react';
import { Task, User } from '../../../types';
import { Project, ProjectCategoryOption, ProjectStatus } from '../../../types/project';
import {
    getProjectColorPreset,
    PROJECT_STATUS_META,
    PROJECT_STATUS_LIST,
    PROJECT_HEALTH_META,
} from '../../../constants/projectConstants';
import { computeProjectUrgencySummary, formatThb } from '../../../utils/projectPortfolioUtils';
import FilterDropdown from '../../common/FilterDropdown';
import BaseModal from '../../ui/BaseModal';
import ProjectThumbnail from '../ProjectThumbnail';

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

    return (
        <BaseModal
            isOpen={isOpen}
            onClose={onClose}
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
            size="2xl"
            bodyClassName="p-0 flex flex-col"
        >
            {/* Search & Filter Toolbar */}
            <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-pink-100/80 bg-gradient-to-r from-rose-50/45 via-white to-sky-50/45 space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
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

                    <div className="w-full sm:w-44">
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

                    <div className="w-full sm:w-44">
                        <FilterDropdown
                            label="ทุกสถานะ"
                            value={statusFilter}
                            onChange={(val) => onStatusFilterChange(val as ProjectStatus | 'ALL')}
                            options={PROJECT_STATUS_LIST.map((st) => ({
                                key: st.key,
                                label: st.label,
                                icon: <span className={`w-2 h-2 rounded-full ${st.dotClass}`} />,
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
                </div>

                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer select-none">
                    <input
                        type="checkbox"
                        checked={includeArchived}
                        onChange={(e) => onIncludeArchivedChange(e.target.checked)}
                        className="rounded border-pink-300 text-pink-500 focus:ring-pink-400"
                    />
                    แสดงโปรเจกต์ที่จัดเก็บแล้ว (Archived)
                </label>
            </div>

            {/* Project Directory List */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain ultra-slim-scroll px-4 sm:px-5 py-3 space-y-2 bg-white">
                {error ? (
                    <div className="py-10 text-center space-y-2.5">
                        <AlertCircle className="w-7 h-7 text-rose-500 mx-auto" />
                        <p className="text-xs font-medium text-slate-600">{error}</p>
                        <button
                            type="button"
                            onClick={onRetry}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-violet-800 bg-violet-100 hover:bg-violet-200 rounded-xl"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            ลองใหม่
                        </button>
                    </div>
                ) : isLoading ? (
                    <div className="space-y-2">
                        {Array.from({ length: 5 }).map((_, idx) => (
                            <div
                                key={idx}
                                className="p-3 rounded-xl border border-pink-100 animate-pulse flex items-center gap-3"
                            >
                                <div className="w-3 h-3 rounded-full bg-rose-100" />
                                <div className="flex-1 space-y-1.5">
                                    <div className="h-3.5 w-1/2 bg-rose-100/80 rounded" />
                                    <div className="h-2.5 w-1/3 bg-slate-100 rounded" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : projects.length === 0 ? (
                    <div className="py-12 text-center space-y-3">
                        <FolderKanban className="w-8 h-8 text-rose-300 mx-auto" />
                        <p className="text-xs font-semibold text-slate-600">
                            ไม่พบโปรเจกต์ที่ตรงกับเงื่อนไข
                        </p>
                        <button
                            type="button"
                            onClick={onCreateProject}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-950 bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 hover:from-rose-300/90 hover:to-violet-300/90 border border-rose-300/75 rounded-xl"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            สร้างโปรเจกต์ใหม่
                        </button>
                    </div>
                ) : (
                    <>
                        {projects.map((project) => {
                            const preset = getProjectColorPreset(project.color);
                            const statusMeta = PROJECT_STATUS_META[project.status] || PROJECT_STATUS_META.ACTIVE;
                            const categoryLabel = categoryLabelMap.get(project.category) || project.category;
                            const owner = project.ownerId ? userMap.get(project.ownerId) : undefined;
                            const taskCount = taskCountByProject.get(project.id) || 0;
                            const projectTasks = allProjectTasks.filter((t) => t.projectId === project.id);
                            const urgency = computeProjectUrgencySummary(project, projectTasks);
                            const healthMeta = PROJECT_HEALTH_META[urgency.computedHealth];

                            return (
                                <div
                                    key={project.id}
                                    className="p-3 rounded-xl border border-pink-100/90 bg-white hover:border-pink-200 hover:bg-rose-50/20 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                                >
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onClose();
                                            onOpenProjectWorkspace(project);
                                        }}
                                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left group/row focus:outline-none"
                                    >
                                        <span
                                            className={`w-1 h-8 rounded-full shrink-0 ${preset.swatchBg}`}
                                            aria-hidden="true"
                                        />
                                        <ProjectThumbnail
                                            size="sm"
                                            name={project.name}
                                            code={project.code}
                                            color={project.color}
                                            thumbnailUrl={project.thumbnailUrl}
                                        />
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-1.5 min-w-0">
                                                {project.code && (
                                                    <span className="text-[11px] font-mono font-semibold text-slate-500 shrink-0 tabular-nums">
                                                        {project.code}
                                                    </span>
                                                )}
                                                <h4 className="text-xs sm:text-sm font-bold text-slate-900 group-hover/row:text-rose-700 truncate transition-colors">
                                                    {project.name}
                                                </h4>
                                            </div>
                                            <div className="text-[11px] text-slate-500 mt-0.5 truncate tabular-nums">
                                                {categoryLabel} ·{' '}
                                                <span className={statusMeta.textClass}>{statusMeta.label}</span> ·{' '}
                                                <span className={healthMeta.textClass}>{healthMeta.label}</span> ·{' '}
                                                <span className="font-semibold text-slate-700">{urgency.progressPercent}%</span>
                                                {project.budgetAmount && project.budgetAmount > 0
                                                    ? ` · งบ ${formatThb(project.budgetAmount)}`
                                                    : ''}
                                                {owner ? ` · ${owner.name}` : ''}
                                                {project.targetLaunchDate
                                                    ? ` · เป้าหมาย ${format(project.targetLaunchDate, 'd MMM', { locale: th })}`
                                                    : ''}
                                                {` · ${taskCount} งานเดือนนี้`}
                                            </div>
                                        </div>
                                    </button>

                                    {/* Row Actions */}
                                    <div className="flex items-center gap-1 shrink-0 justify-end">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                onClose();
                                                onOpenProjectWorkspace(project);
                                            }}
                                            title="เปิด Workspace โปรเจกต์"
                                            aria-label={`เปิด Workspace ${project.name}`}
                                            className="px-2.5 h-[34px] rounded-lg text-[11px] font-semibold text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1 transition-colors"
                                        >
                                            <LayoutDashboard className="w-3.5 h-3.5" />
                                            <span>Workspace</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                onFilterSingleProject(project.id);
                                                onClose();
                                            }}
                                            title="กรองดูเฉพาะโปรเจกต์นี้บนปฏิทิน"
                                            aria-label={`กรองดูเฉพาะ ${project.name}`}
                                            className="px-2.5 h-[34px] rounded-lg text-[11px] font-semibold text-violet-700 hover:bg-violet-50 inline-flex items-center gap-1 transition-colors"
                                        >
                                            <Filter className="w-3.5 h-3.5" />
                                            <span>ดูบนปฏิทิน</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => onTogglePin(project)}
                                            title={project.isPinned ? 'เลิกปักหมุด' : 'ปักหมุด'}
                                            aria-label={project.isPinned ? 'เลิกปักหมุด' : 'ปักหมุด'}
                                            className={`min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center transition-colors ${
                                                project.isPinned
                                                    ? 'text-amber-500 hover:bg-amber-50'
                                                    : 'text-slate-400 hover:text-slate-700 hover:bg-rose-50/70'
                                            }`}
                                        >
                                            <Pin className={`w-3.5 h-3.5 ${project.isPinned ? 'fill-current' : ''}`} />
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => onEditProject(project)}
                                            title="แก้ไขโปรเจกต์"
                                            aria-label={`แก้ไข ${project.name}`}
                                            className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-rose-50/70 transition-colors"
                                        >
                                            <Edit3 className="w-3.5 h-3.5" />
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => onArchiveProject(project)}
                                            title={project.status === 'ARCHIVED' ? 'กู้คืนโปรเจกต์' : 'จัดเก็บโปรเจกต์'}
                                            aria-label={project.status === 'ARCHIVED' ? 'กู้คืนโปรเจกต์' : 'จัดเก็บโปรเจกต์'}
                                            className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-rose-50/70 transition-colors"
                                        >
                                            {project.status === 'ARCHIVED' ? (
                                                <ArchiveRestore className="w-3.5 h-3.5" />
                                            ) : (
                                                <Archive className="w-3.5 h-3.5" />
                                            )}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}

                        {hasMore && (
                            <div className="pt-2">
                                <button
                                    type="button"
                                    onClick={onLoadMore}
                                    disabled={isLoadingMore}
                                    className="w-full py-2.5 text-xs font-semibold text-violet-800 bg-violet-50 hover:bg-violet-100 border border-violet-200/70 rounded-xl flex items-center justify-center gap-1.5 tabular-nums disabled:opacity-60"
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
                    </>
                )}
            </div>
        </BaseModal>
    );
};

export default ProjectDirectoryModal;
