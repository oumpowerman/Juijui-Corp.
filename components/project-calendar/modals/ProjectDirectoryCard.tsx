import React from 'react';
import { format } from 'date-fns';
import { th } from 'date-fns/locale';
import {
    AlertTriangle,
    Archive,
    ArchiveRestore,
    Calendar,
    Edit3,
    Filter,
    LayoutDashboard,
    Pin,
    Plus,
    Sparkles,
    User as UserIcon,
    Wallet,
} from 'lucide-react';
import { Task, User } from '../../../types';
import { Project } from '../../../types/project';
import {
    getProjectColorPreset,
    PROJECT_HEALTH_META,
    PROJECT_STATUS_META,
} from '../../../constants/projectConstants';
import { computeProjectUrgencySummary, formatThb } from '../../../utils/projectPortfolioUtils';
import ProjectThumbnail from '../ProjectThumbnail';

export type DirectoryViewMode = 'GRID' | 'LIST';

interface ProjectDirectoryCardProps {
    project: Project;
    viewMode: DirectoryViewMode;
    categoryLabel: string;
    owner?: User;
    projectTasks: Task[];
    monthTaskCount: number;
    onOpenWorkspace: (project: Project) => void;
    onFilterSingleProject: (projectId: string) => void;
    onTogglePin: (project: Project) => void;
    onEditProject: (project: Project) => void;
    onArchiveProject: (project: Project) => void;
}

export const ProjectDirectoryCard: React.FC<ProjectDirectoryCardProps> = ({
    project,
    viewMode,
    categoryLabel,
    owner,
    projectTasks,
    monthTaskCount,
    onOpenWorkspace,
    onFilterSingleProject,
    onTogglePin,
    onEditProject,
    onArchiveProject,
}) => {
    const preset = getProjectColorPreset(project.color);
    const statusMeta = PROJECT_STATUS_META[project.status] || PROJECT_STATUS_META.ACTIVE;
    const urgency = computeProjectUrgencySummary(project, projectTasks);
    const healthMeta = PROJECT_HEALTH_META[urgency.computedHealth];

    const launchDateLabel = project.targetLaunchDate
        ? `${format(project.targetLaunchDate, 'd MMM', { locale: th })} ${project.targetLaunchDate.getFullYear() + 543}`
        : 'ยังไม่กำหนด';

    const budgetLabel =
        project.budgetAmount && project.budgetAmount > 0
            ? formatThb(project.budgetAmount)
            : 'ยังไม่กำหนด';

    if (viewMode === 'LIST') {
        return (
            <div className="p-3 rounded-2xl border border-pink-100/90 bg-white hover:border-pink-200 hover:bg-rose-50/20 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <button
                    type="button"
                    onClick={() => onOpenWorkspace(project)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left group/row focus:outline-none"
                >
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
                            {project.isPinned && (
                                <Pin className="w-3 h-3 text-amber-500 fill-current shrink-0" />
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            <span className="truncate max-w-[160px]">{categoryLabel}</span>
                            <span className="text-slate-300">·</span>
                            <span className={statusMeta.textClass}>{statusMeta.label}</span>
                            <span className="text-slate-300">·</span>
                            <span className={healthMeta.textClass}>{healthMeta.label}</span>
                            <span className="text-slate-300">·</span>
                            <span className="font-semibold text-slate-700">
                                {urgency.progressPercent}% ({urgency.completedTasks}/{urgency.totalTasks})
                            </span>
                            {owner && (
                                <>
                                    <span className="text-slate-300 hidden md:inline">·</span>
                                    <span className="hidden md:inline truncate max-w-[110px]">
                                        {owner.name}
                                    </span>
                                </>
                            )}
                        </div>
                    </div>
                </button>

                <div className="flex items-center gap-1 shrink-0 justify-end">
                    <button
                        type="button"
                        onClick={() => onOpenWorkspace(project)}
                        title="เปิด Workspace โปรเจกต์"
                        aria-label={`เปิด Workspace ${project.name}`}
                        className="px-2.5 min-h-[36px] rounded-xl text-[11px] font-semibold text-rose-700 bg-rose-50/70 hover:bg-rose-100 border border-pink-200/70 inline-flex items-center gap-1 transition-colors"
                    >
                        <LayoutDashboard className="w-3.5 h-3.5" />
                        <span>Workspace</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => onFilterSingleProject(project.id)}
                        title="กรองดูเฉพาะโปรเจกต์นี้บนปฏิทิน"
                        aria-label={`กรองดูเฉพาะ ${project.name}`}
                        className="px-2.5 min-h-[36px] rounded-xl text-[11px] font-semibold text-violet-700 hover:bg-violet-50 inline-flex items-center gap-1 transition-colors"
                    >
                        <Filter className="w-3.5 h-3.5" />
                        <span>ดูบนปฏิทิน</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => onTogglePin(project)}
                        title={project.isPinned ? 'เลิกปักหมุด' : 'ปักหมุด'}
                        aria-label={project.isPinned ? 'เลิกปักหมุด' : 'ปักหมุด'}
                        className={`min-w-[34px] min-h-[36px] rounded-xl flex items-center justify-center transition-colors ${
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
                        className="min-w-[34px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-rose-50/70 transition-colors"
                    >
                        <Edit3 className="w-3.5 h-3.5" />
                    </button>

                    <button
                        type="button"
                        onClick={() => onArchiveProject(project)}
                        title={project.status === 'ARCHIVED' ? 'กู้คืนโปรเจกต์' : 'จัดเก็บโปรเจกต์'}
                        aria-label={project.status === 'ARCHIVED' ? 'กู้คืนโปรเจกต์' : 'จัดเก็บโปรเจกต์'}
                        className="min-w-[34px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-rose-50/70 transition-colors"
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
    }

    // Rich 2-Column Grid Card
    return (
        <div className="group flex flex-col justify-between p-4 rounded-2xl border border-pink-100/90 bg-white hover:border-pink-200 hover:shadow-md hover:shadow-rose-100/50 transition-all min-h-[212px]">
            <div className="space-y-3">
                {/* Header: Thumbnail + Title + Quick Icons */}
                <div className="flex items-start justify-between gap-2.5">
                    <button
                        type="button"
                        onClick={() => onOpenWorkspace(project)}
                        className="flex items-start gap-3 min-w-0 flex-1 text-left focus:outline-none"
                    >
                        <ProjectThumbnail
                            size="md"
                            name={project.name}
                            code={project.code}
                            color={project.color}
                            thumbnailUrl={project.thumbnailUrl}
                        />
                        <div className="min-w-0 flex-1 pt-0.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                                {project.code && (
                                    <span className="text-[11px] font-mono font-semibold text-slate-500 shrink-0 tabular-nums">
                                        [{project.code}]
                                    </span>
                                )}
                                <h4 className="text-sm font-bold text-slate-900 group-hover:text-rose-700 truncate transition-colors">
                                    {project.name}
                                </h4>
                            </div>

                            {/* Zero-Pill Metadata Line */}
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 mt-1">
                                <span className="truncate max-w-[140px]">{categoryLabel}</span>
                                <span className="text-slate-300">·</span>
                                <span className={`font-semibold ${statusMeta.textClass}`}>
                                    {statusMeta.label}
                                </span>
                                <span className="text-slate-300">·</span>
                                <span className={`font-semibold ${healthMeta.textClass}`}>
                                    {healthMeta.label}
                                </span>
                            </div>
                        </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => onTogglePin(project)}
                            title={project.isPinned ? 'เลิกปักหมุด' : 'ปักหมุด'}
                            aria-label={project.isPinned ? 'เลิกปักหมุด' : 'ปักหมุด'}
                            className={`min-w-[34px] min-h-[34px] rounded-xl flex items-center justify-center transition-colors ${
                                project.isPinned
                                    ? 'text-amber-500 bg-amber-50/80 hover:bg-amber-100/70'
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
                            className="min-w-[34px] min-h-[34px] rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-rose-50/70 transition-colors"
                        >
                            <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => onArchiveProject(project)}
                            title={project.status === 'ARCHIVED' ? 'กู้คืนโปรเจกต์' : 'จัดเก็บโปรเจกต์'}
                            aria-label={project.status === 'ARCHIVED' ? 'กู้คืนโปรเจกต์' : 'จัดเก็บโปรเจกต์'}
                            className="min-w-[34px] min-h-[34px] rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-rose-50/70 transition-colors"
                        >
                            {project.status === 'ARCHIVED' ? (
                                <ArchiveRestore className="w-3.5 h-3.5" />
                            ) : (
                                <Archive className="w-3.5 h-3.5" />
                            )}
                        </button>
                    </div>
                </div>

                {/* Progress Strip */}
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                        <span className="text-slate-500 font-medium">
                            ความคืบหน้า ({urgency.completedTasks}/{urgency.totalTasks} งาน · เดือนนี้ {monthTaskCount})
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                            {urgency.overdueCount > 0 && (
                                <span className="inline-flex items-center gap-0.5 text-rose-600 font-semibold">
                                    <AlertTriangle className="w-3 h-3" />
                                    เกินกำหนด {urgency.overdueCount}
                                </span>
                            )}
                            <span className="font-bold text-slate-800">{urgency.progressPercent}%</span>
                        </div>
                    </div>
                    <div className="h-2 rounded-full bg-rose-50 border border-pink-100/80 overflow-hidden">
                        <div
                            className={`h-full rounded-full ${preset.swatchBg}`}
                            style={{ width: `${Math.max(urgency.progressPercent, urgency.progressPercent > 0 ? 4 : 0)}%` }}
                        />
                    </div>
                </div>

                {/* 3 Key Metrics Row */}
                <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                    <div className="min-w-0 rounded-xl bg-rose-50/30 border border-pink-100/60 px-2.5 py-1.5">
                        <p className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
                            <UserIcon className="w-2.5 h-2.5 shrink-0" />
                            ผู้ดูแล
                        </p>
                        <p className="font-bold text-slate-700 truncate mt-0.5">
                            {owner?.name || 'ไม่ระบุ'}
                        </p>
                    </div>

                    <div className="min-w-0 rounded-xl bg-rose-50/30 border border-pink-100/60 px-2.5 py-1.5">
                        <p className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
                            <Calendar className="w-2.5 h-2.5 shrink-0" />
                            เปิดตัว
                        </p>
                        <p className="font-bold text-slate-700 truncate tabular-nums mt-0.5">
                            {launchDateLabel}
                        </p>
                    </div>

                    <div className="min-w-0 rounded-xl bg-rose-50/30 border border-pink-100/60 px-2.5 py-1.5">
                        <p className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
                            <Wallet className="w-2.5 h-2.5 shrink-0" />
                            งบประมาณ
                        </p>
                        <p className="font-bold text-slate-700 truncate tabular-nums mt-0.5">
                            {budgetLabel}
                        </p>
                    </div>
                </div>
            </div>

            {/* Bottom Action Bar */}
            <div className="mt-3.5 pt-3 border-t border-pink-100/75 flex items-center gap-2">
                <button
                    type="button"
                    onClick={() => onOpenWorkspace(project)}
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-rose-100/90 via-pink-100/90 to-violet-100/90 hover:from-rose-200/90 hover:to-violet-200/90 text-rose-950 border border-pink-200/80 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                    <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
                    <span>เปิด Workspace</span>
                </button>
                <button
                    type="button"
                    onClick={() => onFilterSingleProject(project.id)}
                    className="min-h-[38px] px-3 rounded-xl bg-white hover:bg-violet-50 text-violet-700 border border-violet-200/80 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                >
                    <Filter className="w-3.5 h-3.5 shrink-0" />
                    <span>ดูบนปฏิทิน</span>
                </button>
            </div>
        </div>
    );
};

interface ProjectDirectoryGhostCardProps {
    onCreateProject: () => void;
}

export const ProjectDirectoryGhostCard: React.FC<ProjectDirectoryGhostCardProps> = ({
    onCreateProject,
}) => (
    <button
        type="button"
        onClick={onCreateProject}
        className="group min-h-[212px] p-5 rounded-2xl border-2 border-dashed border-pink-200/90 hover:border-pink-300 bg-rose-50/15 hover:bg-rose-50/45 transition-colors flex flex-col items-center justify-center text-center gap-2.5 outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
    >
        <div className="w-11 h-11 rounded-2xl bg-white border border-pink-200/80 group-hover:bg-pink-500 group-hover:border-pink-500 text-rose-500 group-hover:text-white flex items-center justify-center shadow-xs transition-colors">
            <Plus className="w-5 h-5" />
        </div>
        <div className="space-y-1 max-w-[240px]">
            <p className="text-sm font-bold text-slate-800 group-hover:text-rose-900">
                สร้างโปรเจกต์ใหม่
            </p>
            <p className="text-[11px] text-slate-500 leading-relaxed">
                เริ่มจากเทมเพลตสายงานพร้อมเฟส หรือสร้างโปรเจกต์เปล่าเพื่อวางแผนบนปฏิทิน
            </p>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 group-hover:text-violet-800">
            <Sparkles className="w-3 h-3" />
            รองรับทั้งสินค้าจริง & ดิจิทัล
        </span>
    </button>
);

export default ProjectDirectoryCard;
