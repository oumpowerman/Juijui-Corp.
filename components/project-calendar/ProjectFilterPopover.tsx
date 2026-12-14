import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import {
    Search,
    Pin,
    Check,
    X,
    Plus,
    FolderKanban,
    Loader2,
    RotateCcw,
    AlertCircle,
} from 'lucide-react';
import { Project, ProjectCategoryOption, ProjectStatus } from '../../types/project';
import {
    getProjectColorPreset,
    PROJECT_STATUS_META,
    PROJECT_STATUS_LIST,
} from '../../constants/projectConstants';
import BaseModal from '../ui/BaseModal';
import FilterDropdown from '../common/FilterDropdown';

interface ProjectFilterPopoverProps {
    isOpen: boolean;
    onClose: () => void;
    anchorRef: React.RefObject<HTMLButtonElement | null>;
    projects: Project[];
    pinnedProjects: Project[];
    totalCount: number;
    hasMore: boolean;
    isLoading: boolean;
    isLoadingMore: boolean;
    error: string | null;
    categories: ProjectCategoryOption[];
    selectedProjectIds: string[];
    taskCountByProject: Map<string, number>;
    searchQuery: string;
    categoryFilter: string;
    statusFilter: ProjectStatus | 'ALL';
    includeArchived: boolean;
    onSearchChange: (value: string) => void;
    onCategoryFilterChange: (value: string) => void;
    onStatusFilterChange: (value: ProjectStatus | 'ALL') => void;
    onIncludeArchivedChange: (value: boolean) => void;
    onToggleProject: (projectId: string) => void;
    onSelectProjects: (ids: string[]) => void;
    onClearSelection: () => void;
    onTogglePin: (project: Project) => void;
    onLoadMore: () => void;
    onRetry: () => void;
    onCreateProject: () => void;
}

const popoverVariants: Variants = {
    hidden: { opacity: 0, y: -6, scale: 0.98 },
    visible: {
        opacity: 1,
        y: 0,
        scale: 1,
        transition: { duration: 0.16, ease: [0.16, 1, 0.3, 1] as const },
    },
    exit: {
        opacity: 0,
        y: -4,
        scale: 0.98,
        transition: { duration: 0.12, ease: [0.4, 0, 1, 1] as const },
    },
};

export const ProjectFilterPopover: React.FC<ProjectFilterPopoverProps> = ({
    isOpen,
    onClose,
    anchorRef,
    projects,
    pinnedProjects,
    totalCount,
    hasMore,
    isLoading,
    isLoadingMore,
    error,
    categories,
    selectedProjectIds,
    taskCountByProject,
    searchQuery,
    categoryFilter,
    statusFilter,
    includeArchived,
    onSearchChange,
    onCategoryFilterChange,
    onStatusFilterChange,
    onIncludeArchivedChange,
    onToggleProject,
    onSelectProjects,
    onClearSelection,
    onTogglePin,
    onLoadMore,
    onRetry,
    onCreateProject,
}) => {
    const [localSearch, setLocalSearch] = useState(searchQuery);
    const [isMobile, setIsMobile] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        return window.matchMedia('(max-width: 639px)').matches;
    });
    const panelRef = useRef<HTMLDivElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        setLocalSearch(searchQuery);
    }, [searchQuery]);

    // Debounced server-side search
    useEffect(() => {
        const timer = setTimeout(() => {
            if (localSearch !== searchQuery) {
                onSearchChange(localSearch);
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [localSearch, onSearchChange, searchQuery]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mql = window.matchMedia('(max-width: 639px)');
        const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
        setIsMobile(mql.matches);
        mql.addEventListener('change', onChange);
        return () => mql.removeEventListener('change', onChange);
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        const focusTimer = setTimeout(() => {
            searchInputRef.current?.focus();
        }, 80);
        return () => clearTimeout(focusTimer);
    }, [isOpen]);

    // Outside click & Escape handling for Desktop popover
    useEffect(() => {
        if (!isOpen || isMobile) return;

        const handlePointerDown = (e: MouseEvent) => {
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

        document.addEventListener('mousedown', handlePointerDown);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handlePointerDown);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [anchorRef, isMobile, isOpen, onClose]);

    const categoryLabelMap = useMemo(() => {
        const map = new Map<string, string>();
        categories.forEach((c) => map.set(c.key, c.label));
        return map;
    }, [categories]);

    const selectedSet = useMemo(() => new Set(selectedProjectIds), [selectedProjectIds]);

    const showPinnedSection =
        !searchQuery.trim() &&
        categoryFilter === 'ALL' &&
        statusFilter === 'ALL' &&
        pinnedProjects.length > 0;

    const pinnedIds = useMemo(
        () => new Set(showPinnedSection ? pinnedProjects.map((p) => p.id) : []),
        [pinnedProjects, showPinnedSection]
    );

    const regularProjects = useMemo(
        () => (showPinnedSection ? projects.filter((p) => !pinnedIds.has(p.id)) : projects),
        [pinnedIds, projects, showPinnedSection]
    );

    const handleSelectVisible = () => {
        const visibleIds = Array.from(
            new Set([
                ...selectedProjectIds,
                ...(showPinnedSection ? pinnedProjects.map((p) => p.id) : []),
                ...regularProjects.map((p) => p.id),
            ])
        );
        onSelectProjects(visibleIds);
    };

    const renderProjectRow = (project: Project) => {
        const isSelected = selectedSet.has(project.id);
        const preset = getProjectColorPreset(project.color);
        const statusMeta = PROJECT_STATUS_META[project.status] || PROJECT_STATUS_META.ACTIVE;
        const categoryLabel = categoryLabelMap.get(project.category) || project.category;
        const count = taskCountByProject.get(project.id) || 0;

        return (
            <div
                key={project.id}
                onClick={() => onToggleProject(project.id)}
                role="option"
                aria-selected={isSelected}
                className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-xl cursor-pointer select-none transition-colors ${
                    isSelected
                        ? 'bg-pink-50/85'
                        : 'hover:bg-rose-50/45'
                }`}
            >
                {/* Checkbox */}
                <span
                    className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                            ? 'bg-pink-400 border-pink-400 text-white'
                            : 'border-pink-200 bg-white'
                    }`}
                >
                    {isSelected && <Check className="w-3 h-3 stroke-[2.75]" />}
                </span>

                {/* Color Swatch */}
                <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${preset.swatchBg}`}
                    aria-hidden="true"
                />

                {/* Project Info */}
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                        {project.code && (
                            <span className="text-[11px] font-mono font-semibold text-slate-500 shrink-0 tabular-nums">
                                {project.code}
                            </span>
                        )}
                        <span className="text-xs font-semibold text-slate-800 truncate">
                            {project.name}
                        </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate tabular-nums">
                        {categoryLabel} ·{' '}
                        <span className={statusMeta.textClass}>{statusMeta.label}</span>
                        {' · '}
                        {count} งานเดือนนี้
                    </div>
                </div>

                {/* Pin Button */}
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onTogglePin(project);
                    }}
                    aria-label={project.isPinned ? 'เลิกปักหมุดโปรเจกต์' : 'ปักหมุดโปรเจกต์'}
                    title={project.isPinned ? 'เลิกปักหมุด' : 'ปักหมุดไว้ด้านบน'}
                    className={`min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        project.isPinned
                            ? 'text-amber-500 hover:bg-amber-50'
                            : 'text-slate-300 hover:text-slate-600 hover:bg-slate-100 opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
                    }`}
                >
                    <Pin className={`w-3.5 h-3.5 ${project.isPinned ? 'fill-current' : ''}`} />
                </button>
            </div>
        );
    };

    const filterContent = (
        <div className="flex flex-col h-full min-h-0">
            {/* Search & Filters */}
            <div className="shrink-0 p-3 space-y-2.5 bg-gradient-to-r from-rose-50/75 via-sky-50/55 to-violet-50/75 border-b border-pink-100/80">
                <div className="relative">
                    <Search className="w-3.5 h-3.5 text-rose-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        ref={searchInputRef}
                        type="text"
                        value={localSearch}
                        onChange={(e) => setLocalSearch(e.target.value)}
                        placeholder="ค้นหาชื่อหรือรหัสโปรเจกต์ (เช่น MRC-01)..."
                        className="w-full pl-8 pr-8 py-2 text-xs font-medium bg-white border border-pink-200/80 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-violet-400 focus:bg-white"
                    />
                    {localSearch && (
                        <button
                            type="button"
                            onClick={() => {
                                setLocalSearch('');
                                onSearchChange('');
                            }}
                            aria-label="ล้างคำค้นหา"
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-rose-600 rounded-md"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                {/* Category Strip */}
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
                    <button
                        type="button"
                        onClick={() => onCategoryFilterChange('ALL')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                            categoryFilter === 'ALL'
                                ? 'bg-gradient-to-r from-rose-100 via-pink-100 to-violet-100 text-rose-950 border border-pink-200/80'
                                : 'bg-white/90 border border-pink-100/80 text-slate-600 hover:bg-rose-50/70'
                        }`}
                    >
                        ทุกหมวด
                    </button>
                    {categories.map((cat) => (
                        <button
                            key={cat.key}
                            type="button"
                            onClick={() => onCategoryFilterChange(cat.key)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                                categoryFilter === cat.key
                                    ? 'bg-gradient-to-r from-rose-100 via-pink-100 to-violet-100 text-rose-950 border border-pink-200/80'
                                    : 'bg-white/90 border border-pink-100/80 text-slate-600 hover:bg-rose-50/70'
                            }`}
                        >
                            {cat.label}
                        </button>
                    ))}
                </div>

                {/* Status & Archive Row */}
                <div className="flex items-center justify-between gap-2">
                    <div className="flex-1 min-w-0">
                        <FilterDropdown
                            label="สถานะ: ทั้งหมดที่ใช้งาน"
                            value={statusFilter}
                            onChange={(val) => onStatusFilterChange(val as ProjectStatus | 'ALL')}
                            options={PROJECT_STATUS_LIST.map((st) => ({
                                key: st.key,
                                label: st.label,
                                icon: <span className={`w-2 h-2 rounded-full ${st.dotClass}`} />,
                            }))}
                            searchable={false}
                            usePortal
                            size="sm"
                            accent="pastel"
                            panelWidthClass="w-52"
                        />
                    </div>

                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer select-none whitespace-nowrap shrink-0">
                        <input
                            type="checkbox"
                            checked={includeArchived}
                            onChange={(e) => onIncludeArchivedChange(e.target.checked)}
                            className="rounded border-pink-300 text-pink-500 focus:ring-pink-400"
                        />
                        รวมที่จัดเก็บ
                    </label>
                </div>
            </div>

            {/* Selection Summary Bar */}
            <div className="shrink-0 px-3 py-1.5 bg-white border-b border-pink-100/70 flex items-center justify-between text-[11px]">
                <span className="text-slate-500 font-medium tabular-nums">
                    {selectedProjectIds.length > 0
                        ? `เลือกอยู่ ${selectedProjectIds.length} จาก ${totalCount} โปรเจกต์`
                        : `แสดงทุกโปรเจกต์ (${totalCount})`}
                </span>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={handleSelectVisible}
                        className="text-violet-600 hover:text-violet-800 font-semibold"
                    >
                        เลือกที่แสดง
                    </button>
                    {selectedProjectIds.length > 0 && (
                        <button
                            type="button"
                            onClick={onClearSelection}
                            className="text-rose-500 hover:text-rose-700 font-semibold"
                        >
                            ล้างทั้งหมด
                        </button>
                    )}
                </div>
            </div>

            {/* Scrollable Project List */}
            <div
                role="listbox"
                aria-multiselectable="true"
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain ultra-slim-scroll p-2 space-y-1 max-h-[340px] sm:max-h-[320px]"
            >
                {error ? (
                    <div className="p-4 text-center space-y-2.5">
                        <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
                        <p className="text-xs font-medium text-slate-600">{error}</p>
                        <button
                            type="button"
                            onClick={onRetry}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-violet-800 bg-violet-100 hover:bg-violet-200 rounded-lg"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            ลองใหม่
                        </button>
                    </div>
                ) : isLoading ? (
                    <div className="space-y-2 p-1">
                        {Array.from({ length: 5 }).map((_, idx) => (
                            <div
                                key={idx}
                                className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl animate-pulse"
                            >
                                <div className="w-4 h-4 rounded bg-rose-100/80" />
                                <div className="w-2.5 h-2.5 rounded-full bg-sky-100/80" />
                                <div className="flex-1 space-y-1.5">
                                    <div className="h-3 w-3/5 bg-rose-100/70 rounded" />
                                    <div className="h-2.5 w-2/5 bg-slate-100 rounded" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : projects.length === 0 && !showPinnedSection ? (
                    <div className="py-8 px-4 text-center space-y-2.5">
                        <FolderKanban className="w-7 h-7 text-rose-300 mx-auto" />
                        <p className="text-xs font-semibold text-slate-600">
                            {searchQuery || categoryFilter !== 'ALL' || statusFilter !== 'ALL'
                                ? 'ไม่พบโปรเจกต์ที่ตรงกับเงื่อนไข'
                                : 'ยังไม่มีโปรเจกต์ในพื้นที่ทำงานนี้'}
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                onCreateProject();
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-950 bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 hover:from-rose-300/90 hover:to-violet-300/90 border border-rose-300/70 rounded-lg"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            สร้างโปรเจกต์ใหม่
                        </button>
                    </div>
                ) : (
                    <>
                        {showPinnedSection && (
                            <div className="space-y-0.5 pb-1.5 mb-1.5 border-b border-pink-100">
                                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                                    <Pin className="w-3 h-3 text-amber-500" />
                                    ปักหมุด
                                </div>
                                {pinnedProjects.map(renderProjectRow)}
                            </div>
                        )}

                        {regularProjects.length > 0 && (
                            <div className="space-y-0.5">
                                {showPinnedSection && (
                                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                        โปรเจกต์ทั้งหมด
                                    </div>
                                )}
                                {regularProjects.map(renderProjectRow)}
                            </div>
                        )}

                        {hasMore && (
                            <div className="pt-2 pb-1 px-1">
                                <button
                                    type="button"
                                    onClick={onLoadMore}
                                    disabled={isLoadingMore}
                                    className="w-full py-2 text-xs font-semibold text-violet-800 bg-violet-50 hover:bg-violet-100 border border-violet-200/70 rounded-xl flex items-center justify-center gap-1.5 disabled:opacity-60 tabular-nums"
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

            {/* Footer */}
            <div className="shrink-0 px-3 py-2.5 border-t border-pink-100/80 bg-gradient-to-r from-rose-50/50 via-white to-violet-50/50 flex items-center justify-between gap-2">
                <button
                    type="button"
                    onClick={() => {
                        onClose();
                        onCreateProject();
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-50 rounded-lg transition-colors"
                >
                    <Plus className="w-3.5 h-3.5" />
                    สร้างโปรเจกต์ใหม่
                </button>
                <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-1.5 text-xs font-bold text-rose-950 bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 hover:from-rose-300/90 hover:to-violet-300/90 border border-rose-300/70 rounded-lg transition-colors"
                >
                    เสร็จสิ้น
                </button>
            </div>
        </div>
    );

    if (isMobile) {
        return (
            <BaseModal
                isOpen={isOpen}
                onClose={onClose}
                title="กรองโปรเจกต์"
                subtitle="เลือกแสดงเฉพาะโปรเจกต์ที่ต้องการวางแผน"
                headerIcon={<FolderKanban className="w-4 h-4 text-rose-500" />}
                bodyClassName="p-0"
                size="lg"
            >
                {filterContent}
            </BaseModal>
        );
    }

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    ref={panelRef}
                    key="project-filter-popover"
                    variants={popoverVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    className="absolute left-0 top-full mt-2 z-40 w-[380px] max-w-[90vw] bg-white rounded-2xl border border-pink-200/80 shadow-xl overflow-hidden flex flex-col"
                >
                    {filterContent}
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default ProjectFilterPopover;
