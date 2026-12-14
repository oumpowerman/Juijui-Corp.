import React, { useMemo, useState } from 'react';
import {
    BookmarkPlus,
    Briefcase,
    CheckCircle2,
    ExternalLink,
    FileSpreadsheet,
    FileText,
    Figma,
    FolderOpen,
    Link2,
    Pencil,
    Plus,
    Trash2,
    Wallet,
    Clock,
    AlertTriangle,
} from 'lucide-react';
import { differenceInCalendarDays, startOfDay } from 'date-fns';
import { Priority, Task } from '../../../../types';
import {
    Project,
    ProjectExpense,
    ProjectExternalLink,
    ProjectFormInput,
    ProjectHealthStatus,
    ProjectStatus,
    ProjectUrgencySummary,
} from '../../../../types/project';
import {
    PROJECT_HEALTH_LIST,
    PROJECT_HEALTH_META,
    PROJECT_PRIORITY_LIST,
    PROJECT_STATUS_LIST,
} from '../../../../constants/projectConstants';
import { formatThb } from '../../../../utils/projectPortfolioUtils';
import { formatDisplayDate } from '../../../ui/DatePickerModal';
import FilterDropdown, { type FilterOption } from '../../../common/FilterDropdown';
import WorkspaceCustomSpecsCard from './WorkspaceCustomSpecsCard';

interface WorkspaceOverviewTabProps {
    project: Project;
    urgency: ProjectUrgencySummary;
    projectTasks: Task[];
    expenses: ProjectExpense[];
    onUpdateProject: (projectId: string, partial: Partial<ProjectFormInput>) => Promise<boolean>;
    onEditProject: () => void;
    onSaveAsTemplate: () => Promise<void>;
    isSavingTemplate: boolean;
}

const LINK_KIND_OPTIONS: FilterOption[] = [
    { key: 'FIGMA', label: 'Figma / Design' },
    { key: 'DRIVE', label: 'Google Drive' },
    { key: 'BRIEF', label: 'Brief / Spec' },
    { key: 'SHEET', label: 'Google Sheet' },
    { key: 'OTHER', label: 'ลิงก์อื่นๆ' },
];

const getLinkIcon = (kind?: ProjectExternalLink['kind']) => {
    switch (kind) {
        case 'FIGMA':
            return <Figma className="w-3.5 h-3.5 text-pink-500" />;
        case 'DRIVE':
            return <FolderOpen className="w-3.5 h-3.5 text-amber-500" />;
        case 'BRIEF':
            return <FileText className="w-3.5 h-3.5 text-sky-500" />;
        case 'SHEET':
            return <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />;
        default:
            return <Link2 className="w-3.5 h-3.5 text-violet-500" />;
    }
};

export const WorkspaceOverviewTab: React.FC<WorkspaceOverviewTabProps> = ({
    project,
    urgency,
    expenses,
    onUpdateProject,
    onEditProject,
    onSaveAsTemplate,
    isSavingTemplate,
}) => {
    const [linkLabel, setLinkLabel] = useState('');
    const [linkUrl, setLinkUrl] = useState('');
    const [linkKind, setLinkKind] = useState<ProjectExternalLink['kind']>('FIGMA');
    const [isAddingLink, setIsAddingLink] = useState(false);

    const statusOptions: FilterOption[] = useMemo(
        () =>
            PROJECT_STATUS_LIST.map((s) => ({
                key: s.key,
                label: s.label,
                icon: <span className={`w-2 h-2 rounded-full ${s.dotClass}`} />,
            })),
        []
    );

    const healthOptions: FilterOption[] = useMemo(
        () =>
            PROJECT_HEALTH_LIST.map((h) => ({
                key: h.key,
                label: h.label,
                icon: <span className={`w-2 h-2 rounded-full ${h.dotClass}`} />,
            })),
        []
    );

    const priorityOptions: FilterOption[] = useMemo(
        () =>
            PROJECT_PRIORITY_LIST.map((p) => ({
                key: p.key,
                label: p.label,
                icon: <span className={`w-2 h-2 rounded-full ${p.dotClass}`} />,
            })),
        []
    );

    const budgetStats = useMemo(() => {
        const cap = project.budgetAmount || 0;
        const spent = expenses
            .filter((e) => e.expenseType === 'PAID' || e.expenseType === 'COMMITTED')
            .reduce((acc, e) => acc + e.amount, 0);
        const pct = cap > 0 ? Math.round((spent / cap) * 100) : 0;
        return { cap, spent, pct };
    }, [expenses, project.budgetAmount]);

    const daysToLaunch = useMemo(() => {
        if (!project.targetLaunchDate) return null;
        return differenceInCalendarDays(startOfDay(project.targetLaunchDate), startOfDay(new Date()));
    }, [project.targetLaunchDate]);

    const links = project.externalLinks || [];
    const healthMeta = PROJECT_HEALTH_META[urgency.computedHealth];

    const handleAddLink = async (e: React.FormEvent) => {
        e.preventDefault();
        const cleanLabel = linkLabel.trim();
        let cleanUrl = linkUrl.trim();
        if (!cleanLabel || !cleanUrl) return;
        if (!/^https?:\/\//i.test(cleanUrl)) {
            cleanUrl = `https://${cleanUrl}`;
        }
        setIsAddingLink(true);
        const nextLinks: ProjectExternalLink[] = [
            ...links,
            {
                id: `lnk-${Date.now()}`,
                label: cleanLabel,
                url: cleanUrl,
                kind: linkKind,
            },
        ];
        const ok = await onUpdateProject(project.id, { externalLinks: nextLinks });
        if (ok) {
            setLinkLabel('');
            setLinkUrl('');
        }
        setIsAddingLink(false);
    };

    const handleRemoveLink = async (linkId: string) => {
        const nextLinks = links.filter((l) => l.id !== linkId);
        await onUpdateProject(project.id, { externalLinks: nextLinks });
    };

    return (
        <div className="space-y-4">
            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-2xl border border-pink-100/90 bg-rose-50/35">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                        <span>ความคืบหน้า</span>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    </div>
                    <p className="mt-1 text-xl font-bold text-slate-800 tabular-nums">
                        {urgency.progressPercent}%
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                        เสร็จแล้ว {urgency.completedTasks}/{urgency.totalTasks} งาน
                    </p>
                </div>

                <div className="p-3 rounded-2xl border border-pink-100/90 bg-white">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                        <span>งานค้าง / ติดขัด</span>
                        <AlertTriangle
                            className={`w-3.5 h-3.5 ${
                                urgency.overdueCount > 0 || urgency.blockedCount > 0
                                    ? 'text-rose-500'
                                    : 'text-slate-300'
                            }`}
                        />
                    </div>
                    <p className="mt-1 text-xl font-bold text-slate-800 tabular-nums">
                        {urgency.overdueCount + urgency.blockedCount}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                        เลยกำหนด {urgency.overdueCount} · รอต่อ {urgency.blockedCount}
                    </p>
                </div>

                <div className="p-3 rounded-2xl border border-pink-100/90 bg-white">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                        <span>งบประมาณที่ใช้</span>
                        <Wallet className="w-3.5 h-3.5 text-violet-500" />
                    </div>
                    <p className="mt-1 text-lg sm:text-xl font-bold text-slate-800 tabular-nums truncate">
                        {formatThb(budgetStats.spent)}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums truncate">
                        {budgetStats.cap > 0
                            ? `จากงบ ${formatThb(budgetStats.cap)} (${budgetStats.pct}%)`
                            : 'ยังไม่กำหนดเพดานงบ'}
                    </p>
                </div>

                <div className="p-3 rounded-2xl border border-pink-100/90 bg-sky-50/35">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                        <span>กำหนดเปิดตัว</span>
                        <Clock className="w-3.5 h-3.5 text-sky-500" />
                    </div>
                    <p className="mt-1 text-xl font-bold text-slate-800 tabular-nums">
                        {daysToLaunch === null
                            ? '—'
                            : daysToLaunch > 0
                              ? `อีก ${daysToLaunch} วัน`
                              : daysToLaunch === 0
                                ? 'วันนี้'
                                : `เลย ${Math.abs(daysToLaunch)} วัน`}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums truncate">
                        {project.targetLaunchDate
                            ? formatDisplayDate(project.targetLaunchDate)
                            : 'ยังไม่ระบุ Target Launch'}
                    </p>
                </div>
            </div>

            {/* Quick Status, Health & Priority Controls */}
            <div className="p-3.5 rounded-2xl border border-pink-100/90 bg-white space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h4 className="text-xs font-bold text-slate-800">สถานะและการควบคุมด่วน</h4>
                        <p className="text-[11px] text-slate-500">
                            สถานะสุขภาพคำนวณอัตโนมัติ: <span className={`font-semibold ${healthMeta.textClass}`}>{healthMeta.label}</span>
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={onSaveAsTemplate}
                            disabled={isSavingTemplate}
                            className="px-3 py-1.5 rounded-xl border border-violet-200 bg-violet-50/80 hover:bg-violet-100 text-violet-700 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                        >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            {isSavingTemplate ? 'กำลังบันทึก...' : 'บันทึกเป็นเทมเพลต'}
                        </button>
                        <button
                            type="button"
                            onClick={onEditProject}
                            className="px-3 py-1.5 rounded-xl border border-pink-200 bg-rose-50/70 hover:bg-rose-100 text-rose-800 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                        >
                            <Pencil className="w-3.5 h-3.5" />
                            แก้ไขโปรเจกต์
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                        <span className="block text-[11px] font-semibold text-slate-500 mb-1">สถานะโปรเจกต์</span>
                        <FilterDropdown
                            label="สถานะ"
                            value={project.status}
                            onChange={(val) =>
                                onUpdateProject(project.id, { status: val as ProjectStatus })
                            }
                            options={statusOptions}
                            showAllOption={false}
                            clearable={false}
                            searchable={false}
                            usePortal
                            portalZIndexClass="z-[75]"
                            size="sm"
                            accent="pastel"
                            panelWidthClass="w-56"
                        />
                    </div>
                    <div>
                        <span className="block text-[11px] font-semibold text-slate-500 mb-1">สุขภาพแผนงาน (Health)</span>
                        <FilterDropdown
                            label="Health"
                            value={project.healthStatus || 'ON_TRACK'}
                            onChange={(val) =>
                                onUpdateProject(project.id, {
                                    healthStatus: val as ProjectHealthStatus,
                                })
                            }
                            options={healthOptions}
                            showAllOption={false}
                            clearable={false}
                            searchable={false}
                            usePortal
                            portalZIndexClass="z-[75]"
                            size="sm"
                            accent="pastel"
                            panelWidthClass="w-56"
                        />
                    </div>
                    <div>
                        <span className="block text-[11px] font-semibold text-slate-500 mb-1">ความสำคัญ (Priority)</span>
                        <FilterDropdown
                            label="Priority"
                            value={project.priority || 'MEDIUM'}
                            onChange={(val) =>
                                onUpdateProject(project.id, { priority: val as Priority })
                            }
                            options={priorityOptions}
                            showAllOption={false}
                            clearable={false}
                            searchable={false}
                            usePortal
                            portalZIndexClass="z-[75]"
                            size="sm"
                            accent="pastel"
                            panelWidthClass="w-52"
                        />
                    </div>
                </div>
            </div>

            {/* Description & Client/Vendor Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl border border-pink-100/90 bg-white space-y-1.5">
                    <h4 className="text-xs font-bold text-slate-800">ขอบเขตงานและรายละเอียด</h4>
                    <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                        {project.description?.trim() || 'ยังไม่ได้ระบุคำอธิบายขอบเขตงานของโปรเจกต์'}
                    </p>
                    <div className="pt-1.5 text-[11px] text-slate-500 flex flex-wrap gap-3 tabular-nums">
                        <span>
                            วันเริ่ม: <strong className="text-slate-700">{project.startDate ? formatDisplayDate(project.startDate) : '—'}</strong>
                        </span>
                        <span>
                            Target Launch: <strong className="text-slate-700">{project.targetLaunchDate ? formatDisplayDate(project.targetLaunchDate) : '—'}</strong>
                        </span>
                    </div>
                </div>

                <div className="p-3.5 rounded-2xl border border-pink-100/90 bg-white space-y-2">
                    <div className="flex items-center gap-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-rose-500" />
                        <h4 className="text-xs font-bold text-slate-800">ลูกค้า / คู่ค้า & ซัพพลายเออร์</h4>
                    </div>
                    <div className="space-y-1 text-xs text-slate-600">
                        <div className="flex justify-between gap-2">
                            <span className="text-slate-400">ลูกค้า / แบรนด์:</span>
                            <span className="font-semibold text-slate-800 truncate">
                                {project.clientName?.trim() || 'โปรเจกต์ภายในทีม'}
                            </span>
                        </div>
                        <div className="flex justify-between gap-2">
                            <span className="text-slate-400">ซัพพลายเออร์ / โรงงาน:</span>
                            <span className="font-semibold text-slate-800 truncate">
                                {project.vendorName?.trim() || 'ยังไม่ระบุ'}
                            </span>
                        </div>
                        {project.vendorContact?.trim() && (
                            <div className="flex justify-between gap-2">
                                <span className="text-slate-400">ช่องทางติดต่อ:</span>
                                <span className="font-medium text-slate-700 truncate tabular-nums">
                                    {project.vendorContact}
                                </span>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Flexible Project Custom Specs (SKU, MOQ, FDA, Dimensions, URLs, etc.) */}
            <WorkspaceCustomSpecsCard
                project={project}
                onUpdateProject={onUpdateProject}
            />

            {/* External Links Manager */}
            <div className="p-3.5 rounded-2xl border border-pink-100/90 bg-white space-y-3">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                        <Link2 className="w-3.5 h-3.5 text-violet-500" />
                        <h4 className="text-xs font-bold text-slate-800">
                            ไฟล์งาน & ลิงก์อ้างอิง ({links.length})
                        </h4>
                    </div>
                </div>

                {links.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {links.map((lnk) => (
                            <div
                                key={lnk.id}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-pink-100/80 bg-rose-50/30 hover:bg-rose-50/60 transition-colors"
                            >
                                <a
                                    href={lnk.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-2 min-w-0 flex-1 text-xs font-semibold text-slate-700 hover:text-rose-700"
                                >
                                    {getLinkIcon(lnk.kind)}
                                    <span className="truncate">{lnk.label}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0 text-slate-400" />
                                </a>
                                <button
                                    type="button"
                                    onClick={() => handleRemoveLink(lnk.id)}
                                    aria-label={`ลบลิงก์ ${lnk.label}`}
                                    className="p-1 text-slate-400 hover:text-rose-600 rounded-lg transition-colors shrink-0"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-xs text-slate-400 py-1">
                        ยังไม่มีลิงก์ไฟล์อ้างอิง เพิ่มลิงก์ Figma, Drive หรือ Brief เพื่อรวมศูนย์ข้อมูลทีม
                    </p>
                )}

                <form onSubmit={handleAddLink} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1 border-t border-pink-100/60">
                    <div className="sm:col-span-3">
                        <FilterDropdown
                            label="ประเภท"
                            value={linkKind || 'FIGMA'}
                            onChange={(val) => setLinkKind(val as ProjectExternalLink['kind'])}
                            options={LINK_KIND_OPTIONS}
                            showAllOption={false}
                            clearable={false}
                            searchable={false}
                            usePortal
                            portalZIndexClass="z-[75]"
                            size="sm"
                            accent="pastel"
                            panelWidthClass="w-48"
                        />
                    </div>
                    <input
                        type="text"
                        value={linkLabel}
                        onChange={(e) => setLinkLabel(e.target.value)}
                        placeholder="ชื่อลิงก์ เช่น Final Artwork"
                        className="sm:col-span-4 px-3 py-1.5 min-h-[34px] rounded-xl border border-pink-200/80 bg-rose-50/25 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-violet-400 outline-none"
                    />
                    <input
                        type="text"
                        value={linkUrl}
                        onChange={(e) => setLinkUrl(e.target.value)}
                        placeholder="https://..."
                        className="sm:col-span-3 px-3 py-1.5 min-h-[34px] rounded-xl border border-pink-200/80 bg-rose-50/25 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-violet-400 outline-none"
                    />
                    <button
                        type="submit"
                        disabled={isAddingLink || !linkLabel.trim() || !linkUrl.trim()}
                        className="sm:col-span-2 min-h-[34px] px-3 py-1.5 rounded-xl bg-pink-500 hover:bg-pink-600 text-white text-xs font-semibold flex items-center justify-center gap-1 transition-colors disabled:opacity-45"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        เพิ่ม
                    </button>
                </form>
            </div>
        </div>
    );
};
export default WorkspaceOverviewTab;
