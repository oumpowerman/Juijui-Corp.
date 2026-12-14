import React, { useState, useEffect } from 'react';
import { format } from 'date-fns';
import {
    FolderKanban,
    Check,
    Pin,
    Trash2,
    Archive,
    ArchiveRestore,
    Loader2,
    Upload,
    X,
} from 'lucide-react';
import ProjectThumbnail from '../ProjectThumbnail';
import PastelDateTrigger from '../PastelDateTrigger';
import FilterDropdown, { type FilterOption } from '../../common/FilterDropdown';
import { Priority, User } from '../../../types';
import {
    Project,
    ProjectCategoryOption,
    ProjectFormInput,
    ProjectHealthStatus,
    ProjectStatus,
    ProjectTemplate,
} from '../../../types/project';
import {
    PROJECT_COLOR_PRESETS,
    DEFAULT_PROJECT_COLOR,
    PROJECT_STATUS_LIST,
    PROJECT_PRIORITY_LIST,
    PROJECT_HEALTH_LIST,
    PROJECT_SPEC_STARTER_PACKS,
} from '../../../constants/projectConstants';
import { useGlobalDialog } from '../../../context/GlobalDialogContext';
import BaseModal from '../../ui/BaseModal';

interface ProjectFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    project?: Project | null;
    categories: ProjectCategoryOption[];
    templates?: ProjectTemplate[];
    users: User[];
    currentUser: User;
    onSubmit: (
        input: ProjectFormInput,
        existingId?: string,
        templateId?: string | null
    ) => Promise<Project | null>;
    onUploadThumbnail?: (file: File, projectId?: string) => Promise<string | null>;
    onArchive?: (project: Project) => Promise<boolean>;
    onDelete?: (project: Project) => Promise<boolean>;
    zIndexClass?: string;
}

const toInputDate = (d?: Date | null): string => {
    if (!d) return '';
    const dateObj = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(dateObj.getTime())) return '';
    return format(dateObj, 'yyyy-MM-dd');
};

const fromInputDate = (str: string): Date | null => {
    if (!str) return null;
    const parts = str.split('-');
    if (parts.length !== 3) return null;
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
};

export const ProjectFormModal: React.FC<ProjectFormModalProps> = ({
    isOpen,
    onClose,
    project,
    categories,
    templates = [],
    users,
    currentUser,
    onSubmit,
    onUploadThumbnail,
    onArchive,
    onDelete,
    zIndexClass = 'z-50',
}) => {
    const { showConfirm } = useGlobalDialog();
    const isEditMode = Boolean(project?.id);
    const fileInputRef = React.useRef<HTMLInputElement>(null);

    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [category, setCategory] = useState<string>('MERCHANDISE');
    const [status, setStatus] = useState<ProjectStatus>('ACTIVE');
    const [priority, setPriority] = useState<Priority>('MEDIUM');
    const [healthStatus, setHealthStatus] = useState<ProjectHealthStatus>('ON_TRACK');
    const [color, setColor] = useState<string>(DEFAULT_PROJECT_COLOR);
    const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
    const [isUploadingThumb, setIsUploadingThumb] = useState(false);
    const [ownerId, setOwnerId] = useState<string>(currentUser.id);
    const [startDateStr, setStartDateStr] = useState<string>('');
    const [targetLaunchDateStr, setTargetLaunchDateStr] = useState<string>('');
    const [budgetAmountStr, setBudgetAmountStr] = useState<string>('');
    const [clientName, setClientName] = useState<string>('');
    const [vendorName, setVendorName] = useState<string>('');
    const [vendorContact, setVendorContact] = useState<string>('');
    const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
    const [description, setDescription] = useState('');
    const [isPinned, setIsPinned] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    const lastInitKeyRef = React.useRef<string>('');

    useEffect(() => {
        if (!isOpen) {
            lastInitKeyRef.current = '';
            return;
        }
        const initKey = `${project?.id || 'new'}`;
        if (lastInitKeyRef.current === initKey) return;
        lastInitKeyRef.current = initKey;

        setFormError(null);
        setIsSubmitting(false);
        setIsUploadingThumb(false);

        if (project) {
            setName(project.name || '');
            setCode(project.code || '');
            setCategory(project.category || categories[0]?.key || 'PRODUCT');
            setStatus(project.status || 'ACTIVE');
            setPriority(project.priority || 'MEDIUM');
            setHealthStatus(project.healthStatus || 'ON_TRACK');
            setColor(project.color || DEFAULT_PROJECT_COLOR);
            setThumbnailUrl(project.thumbnailUrl || null);
            setOwnerId(project.ownerId || currentUser.id);
            setStartDateStr(toInputDate(project.startDate));
            setTargetLaunchDateStr(toInputDate(project.targetLaunchDate));
            setBudgetAmountStr(
                typeof project.budgetAmount === 'number' && project.budgetAmount > 0
                    ? String(project.budgetAmount)
                    : ''
            );
            setClientName(project.clientName || '');
            setVendorName(project.vendorName || '');
            setVendorContact(project.vendorContact || '');
            setSelectedTemplateId('');
            setDescription(project.description || '');
            setIsPinned(Boolean(project.isPinned));
        } else {
            setName('');
            setCode('');
            setCategory(categories[0]?.key || 'MERCHANDISE');
            setStatus('ACTIVE');
            setPriority('MEDIUM');
            setHealthStatus('ON_TRACK');
            setColor(DEFAULT_PROJECT_COLOR);
            setThumbnailUrl(null);
            setOwnerId(currentUser.id);
            setStartDateStr(format(new Date(), 'yyyy-MM-dd'));
            setTargetLaunchDateStr('');
            setBudgetAmountStr('');
            setClientName('');
            setVendorName('');
            setVendorContact('');
            setSelectedTemplateId('');
            setDescription('');
            setIsPinned(false);
        }
    }, [categories, currentUser.id, isOpen, project]);

    const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file || !onUploadThumbnail) return;
        setIsUploadingThumb(true);
        try {
            const url = await onUploadThumbnail(file, project?.id);
            if (url) {
                setThumbnailUrl(url);
            }
        } finally {
            setIsUploadingThumb(false);
        }
    };

    const activeUsers = users.filter((u) => u.isActive !== false);

    const handleSubmit = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        const trimmedName = name.trim();
        if (!trimmedName) {
            setFormError('กรุณาระบุชื่อโปรเจกต์');
            return;
        }

        const startDate = fromInputDate(startDateStr);
        const targetLaunchDate = fromInputDate(targetLaunchDateStr);
        if (startDate && targetLaunchDate && targetLaunchDate < startDate) {
            setFormError('วันเปิดตัวเป้าหมายต้องไม่น้อยกว่าวันเริ่มต้น');
            return;
        }

        setFormError(null);
        setIsSubmitting(true);
        try {
            const parsedBudget = Number(budgetAmountStr);
            const budgetAmount =
                budgetAmountStr.trim() !== '' && Number.isFinite(parsedBudget) && parsedBudget >= 0
                    ? parsedBudget
                    : 0;

            const selectedTpl =
                !isEditMode && selectedTemplateId
                    ? templates.find((t) => t.id === selectedTemplateId)
                    : undefined;
            const starterPack = selectedTpl?.recommendedSpecPackId
                ? PROJECT_SPEC_STARTER_PACKS.find(
                      (p) => p.id === selectedTpl.recommendedSpecPackId
                  )
                : undefined;
            const initialCustomSpecs = starterPack
                ? starterPack.fields.map((f) => ({
                      id: crypto.randomUUID(),
                      label: f.label,
                      value: '',
                      group: f.group,
                  }))
                : undefined;

            const saved = await onSubmit(
                {
                    name: trimmedName,
                    code: code.trim().toUpperCase(),
                    category,
                    status,
                    priority,
                    healthStatus,
                    color,
                    thumbnailUrl: thumbnailUrl || null,
                    ownerId: ownerId || null,
                    startDate,
                    targetLaunchDate,
                    budgetAmount,
                    clientName: clientName.trim(),
                    vendorName: vendorName.trim(),
                    vendorContact: vendorContact.trim(),
                    description: description.trim(),
                    ...(initialCustomSpecs ? { customSpecs: initialCustomSpecs } : {}),
                    isPinned,
                },
                project?.id,
                !isEditMode && selectedTemplateId ? selectedTemplateId : null
            );
            if (saved) {
                onClose();
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleTemplateSelect = (tplId: string) => {
        if (tplId === 'ALL' || !tplId) {
            setSelectedTemplateId('');
            return;
        }
        setSelectedTemplateId(tplId);
        const tpl = templates.find((t) => t.id === tplId);
        if (tpl) {
            setCategory(tpl.category);
            if (tpl.defaultColor) setColor(tpl.defaultColor);
        }
    };

    const categoryOptions: FilterOption[] = categories.map((c) => ({
        key: c.key,
        label: c.label,
    }));

    const statusOptions: FilterOption[] = PROJECT_STATUS_LIST.map((st) => ({
        key: st.key,
        label: st.label,
        icon: <span className={`w-2 h-2 rounded-full ${st.dotClass}`} />,
    }));

    const priorityOptions: FilterOption[] = PROJECT_PRIORITY_LIST.map((p) => ({
        key: p.key,
        label: p.label,
        icon: <span className={`w-2 h-2 rounded-full ${p.dotClass}`} />,
    }));

    const healthOptions: FilterOption[] = PROJECT_HEALTH_LIST.map((h) => ({
        key: h.key,
        label: h.label,
        icon: <span className={`w-2 h-2 rounded-full ${h.dotClass}`} />,
    }));

    const ownerOptions: FilterOption[] = activeUsers.map((u) => ({
        key: u.id,
        label: u.name,
        subLabel: u.position || undefined,
    }));

    const templateOptions: FilterOption[] = templates.map((t) => {
        const groupLabel =
            t.industryGroup === 'PHYSICAL'
                ? 'สินค้าจริง'
                : t.industryGroup === 'OFFLINE'
                  ? 'ออฟไลน์'
                  : t.industryGroup === 'DIGITAL'
                    ? 'ดิจิทัล'
                    : 'องค์กร';
        return {
            key: t.id,
            label: t.name,
            subLabel: `${groupLabel} · ${t.phases.length} เฟส`,
        };
    });

    const handleArchiveClick = async () => {
        if (!project || !onArchive) return;
        setIsSubmitting(true);
        try {
            const ok = await onArchive(project);
            if (ok) onClose();
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteClick = async () => {
        if (!project || !onDelete) return;
        const confirmed = await showConfirm(
            `ต้องการลบโปรเจกต์ "${project.name}" ใช่หรือไม่? (ขั้นตอนงานเดิมในระบบจะไม่ถูกลบทิ้ง)`,
            'ยืนยันการลบโปรเจกต์'
        );
        if (!confirmed) return;

        setIsSubmitting(true);
        try {
            const ok = await onDelete(project);
            if (ok) onClose();
        } finally {
            setIsSubmitting(false);
        }
    };

    const footerContent = (
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
            {isEditMode && project ? (
                <div className="flex items-center gap-1.5 justify-center sm:justify-start">
                    {onArchive && (
                        <button
                            type="button"
                            onClick={handleArchiveClick}
                            disabled={isSubmitting}
                            className="px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-rose-50 rounded-xl inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                        >
                            {project.status === 'ARCHIVED' ? (
                                <>
                                    <ArchiveRestore className="w-3.5 h-3.5" />
                                    กู้คืน
                                </>
                            ) : (
                                <>
                                    <Archive className="w-3.5 h-3.5" />
                                    จัดเก็บ
                                </>
                            )}
                        </button>
                    )}
                    {onDelete && (
                        <button
                            type="button"
                            onClick={handleDeleteClick}
                            disabled={isSubmitting}
                            className="px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            ลบ
                        </button>
                    )}
                </div>
            ) : (
                <div className="hidden sm:block" />
            )}

            <div className="flex flex-col-reverse sm:flex-row items-center gap-2">
                <button
                    type="button"
                    onClick={onClose}
                    disabled={isSubmitting}
                    className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-pink-200/80 hover:bg-rose-50/60 rounded-xl transition-colors"
                >
                    ยกเลิก
                </button>
                <button
                    type="button"
                    onClick={() => handleSubmit()}
                    disabled={isSubmitting || !name.trim()}
                    className="w-full sm:w-auto px-4 py-2 text-xs font-bold text-rose-950 bg-gradient-to-r from-rose-200 via-pink-200 to-violet-200 hover:from-rose-300/90 hover:to-violet-300/90 border border-rose-300/75 rounded-xl inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors disabled:opacity-50"
                >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isEditMode ? 'บันทึกการแก้ไข' : 'สร้างโปรเจกต์'}</span>
                </button>
            </div>
        </div>
    );

    return (
        <BaseModal
            isOpen={isOpen}
            onClose={onClose}
            title={isEditMode ? 'แก้ไขข้อมูลโปรเจกต์' : 'สร้างโปรเจกต์ใหม่'}
            subtitle={isEditMode ? project?.name : 'กำหนดหมวดหมู่ สีประจำโปรเจกต์ และช่วงเวลา'}
            headerIcon={
                <div className="w-8 h-8 rounded-xl bg-white/90 border border-pink-200/80 text-rose-500 flex items-center justify-center shadow-2xs">
                    <FolderKanban className="w-4 h-4" />
                </div>
            }
            footer={footerContent}
            size="xl"
            zIndexClass={zIndexClass}
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                {formError && (
                    <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                        {formError}
                    </div>
                )}

                {/* Compact Project Cover Image Picker */}
                {onUploadThumbnail && (
                    <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-gradient-to-r from-rose-50/55 via-white to-sky-50/55 border border-pink-100/90">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleFilePicked}
                            className="hidden"
                        />
                        <ProjectThumbnail
                            size="lg"
                            name={name || 'โปรเจกต์'}
                            code={code}
                            color={color}
                            thumbnailUrl={thumbnailUrl}
                            editable
                            isUploading={isUploadingThumb}
                            onClick={() => fileInputRef.current?.click()}
                        />
                        <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-800">
                                รูปปกโปรเจกต์ (ไม่บังคับ)
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                                แสดงบนแถวแยกโปรเจกต์และชิปปักหมุดเพื่อให้แยกสินค้า/งานได้ทันที
                            </p>
                            <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                                <button
                                    type="button"
                                    disabled={isUploadingThumb || isSubmitting}
                                    onClick={() => fileInputRef.current?.click()}
                                    className="px-2.5 py-1 rounded-lg bg-white border border-pink-200/80 hover:bg-rose-50/70 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                                >
                                    <Upload className="w-3 h-3 text-rose-500" />
                                    <span>{thumbnailUrl ? 'เปลี่ยนรูป' : 'อัปโหลดรูป'}</span>
                                </button>
                                {thumbnailUrl && (
                                    <button
                                        type="button"
                                        disabled={isUploadingThumb || isSubmitting}
                                        onClick={() => setThumbnailUrl(null)}
                                        className="px-2 py-1 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 transition-colors"
                                    >
                                        <X className="w-3 h-3" />
                                        <span>ลบรูป</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* Name & Short Code */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-3 space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            ชื่อโปรเจกต์ <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="เช่น Merchandise เสื้อยืด Collection Q4"
                            maxLength={140}
                            autoFocus
                            required
                            className="w-full px-3 py-2 text-xs font-medium bg-white border border-pink-200/80 rounded-xl text-slate-900 focus:outline-none focus:border-violet-400"
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            รหัสย่อ
                        </label>
                        <input
                            type="text"
                            value={code}
                            onChange={(e) => setCode(e.target.value.toUpperCase())}
                            placeholder="MRC-01"
                            maxLength={16}
                            className="w-full px-3 py-2 text-xs font-mono font-semibold uppercase bg-white border border-pink-200/80 rounded-xl text-slate-900 focus:outline-none focus:border-violet-400"
                        />
                    </div>
                </div>

                {/* Template Blueprint Picker (Create Mode) */}
                {!isEditMode && templates.length > 0 && (
                    <div className="p-3 rounded-2xl border border-violet-200/75 bg-violet-50/35 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-700">
                                เริ่มจากเทมเพลตสำเร็จรูป (ไม่บังคับ)
                            </span>
                            {selectedTemplateId && (
                                <span className="text-[11px] font-semibold text-violet-700">
                                    สร้างเฟส & ขั้นตอนงานอัตโนมัติ
                                </span>
                            )}
                        </div>
                        <FilterDropdown
                            label="สร้างโปรเจกต์เปล่า (ไม่ใช้เทมเพลต)"
                            value={selectedTemplateId || 'ALL'}
                            onChange={handleTemplateSelect}
                            options={templateOptions}
                            showAllOption
                            clearable
                            searchable
                            usePortal
                            portalZIndexClass="z-[75]"
                            size="sm"
                            accent="pastel"
                            panelWidthClass="w-80"
                        />
                    </div>
                )}

                {/* Category, Status, Priority, Health */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            หมวดหมู่โปรเจกต์
                        </label>
                        <FilterDropdown
                            label="หมวดหมู่"
                            value={category}
                            onChange={setCategory}
                            options={categoryOptions}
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

                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            สถานะโปรเจกต์
                        </label>
                        <FilterDropdown
                            label="สถานะ"
                            value={status}
                            onChange={(val) => setStatus(val as ProjectStatus)}
                            options={statusOptions}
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

                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            ความสำคัญ
                        </label>
                        <FilterDropdown
                            label="Priority"
                            value={priority}
                            onChange={(val) => setPriority(val as Priority)}
                            options={priorityOptions}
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

                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            สุขภาพแผนงาน
                        </label>
                        <FilterDropdown
                            label="Health"
                            value={healthStatus}
                            onChange={(val) => setHealthStatus(val as ProjectHealthStatus)}
                            options={healthOptions}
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

                {/* Color Presets */}
                <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                        สีแถบโปรเจกต์บนปฏิทิน
                    </label>
                    <div className="flex items-center gap-2 flex-wrap">
                        {PROJECT_COLOR_PRESETS.map((preset) => {
                            const selected = color.toUpperCase() === preset.hex.toUpperCase();
                            return (
                                <button
                                    key={preset.hex}
                                    type="button"
                                    onClick={() => setColor(preset.hex)}
                                    title={preset.label}
                                    aria-label={`เลือกสี ${preset.label}`}
                                    aria-pressed={selected}
                                    className={`w-8 h-8 rounded-xl ${preset.swatchBg} flex items-center justify-center text-white transition-colors ${
                                        selected ? 'ring-2 ring-offset-2 ring-rose-400' : 'opacity-85 hover:opacity-100'
                                    }`}
                                >
                                    {selected && <Check className="w-4 h-4 stroke-[2.5]" />}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Owner, Dates & Budget */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            ผู้ดูแลหลัก (Owner)
                        </label>
                        <FilterDropdown
                            label="ไม่ระบุผู้ดูแล"
                            value={ownerId || 'ALL'}
                            onChange={(val) => setOwnerId(val === 'ALL' ? '' : val)}
                            options={ownerOptions}
                            showAllOption
                            clearable
                            searchable
                            usePortal
                            portalZIndexClass="z-[75]"
                            size="sm"
                            accent="pastel"
                            panelWidthClass="w-64"
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            วันเริ่มโปรเจกต์
                        </label>
                        <PastelDateTrigger
                            value={startDateStr}
                            onChange={(next) => {
                                setStartDateStr(next);
                                if (next && targetLaunchDateStr && next > targetLaunchDateStr) {
                                    setTargetLaunchDateStr('');
                                }
                            }}
                            placeholder="เลือกวันเริ่มต้น"
                            title="เลือกวันเริ่มโปรเจกต์"
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            เป้าหมายวันเปิดตัว
                        </label>
                        <PastelDateTrigger
                            value={targetLaunchDateStr}
                            onChange={setTargetLaunchDateStr}
                            minDateStr={startDateStr || undefined}
                            placeholder="เลือกวันเปิดตัว"
                            title="เลือกเป้าหมายวันเปิดตัว"
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            งบประมาณตั้งไว้ (บาท)
                        </label>
                        <input
                            type="number"
                            min={0}
                            step="1"
                            value={budgetAmountStr}
                            onChange={(e) => setBudgetAmountStr(e.target.value)}
                            placeholder="เช่น 150000"
                            className="w-full min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-white border border-pink-200/80 rounded-xl text-slate-800 focus:outline-none focus:border-violet-400 tabular-nums"
                        />
                    </div>
                </div>

                {/* Client & Vendor Partner */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            ลูกค้า / แบรนด์
                        </label>
                        <input
                            type="text"
                            value={clientName}
                            onChange={(e) => setClientName(e.target.value)}
                            placeholder="ชื่อลูกค้า หรือโปรเจกต์ภายใน"
                            className="w-full px-3 py-2 text-xs bg-white border border-pink-200/80 rounded-xl text-slate-800 focus:outline-none focus:border-violet-400"
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            ซัพพลายเออร์ / โรงงาน
                        </label>
                        <input
                            type="text"
                            value={vendorName}
                            onChange={(e) => setVendorName(e.target.value)}
                            placeholder="ชื่อโรงงาน / Partner"
                            className="w-full px-3 py-2 text-xs bg-white border border-pink-200/80 rounded-xl text-slate-800 focus:outline-none focus:border-violet-400"
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                            ติดต่อซัพพลายเออร์
                        </label>
                        <input
                            type="text"
                            value={vendorContact}
                            onChange={(e) => setVendorContact(e.target.value)}
                            placeholder="Line OA / เบอร์โทร"
                            className="w-full px-3 py-2 text-xs bg-white border border-pink-200/80 rounded-xl text-slate-800 focus:outline-none focus:border-violet-400"
                        />
                    </div>
                </div>

                {/* Description */}
                <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">
                        รายละเอียดเพิ่มเติม
                    </label>
                    <textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        rows={2}
                        placeholder="สรุปเป้าหมาย สเปกสินค้า หรือหมายเหตุสำคัญ..."
                        className="w-full px-3 py-2 text-xs bg-white border border-pink-200/80 rounded-xl text-slate-800 focus:outline-none focus:border-violet-400 resize-none"
                    />
                </div>

                {/* Pin Checkbox */}
                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-gradient-to-r from-rose-50/75 via-white to-sky-50/75 border border-pink-200/70 cursor-pointer select-none">
                    <input
                        type="checkbox"
                        checked={isPinned}
                        onChange={(e) => setIsPinned(e.target.checked)}
                        className="rounded border-pink-300 text-pink-500 focus:ring-pink-400"
                    />
                    <Pin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="text-xs font-semibold text-slate-700">
                        ปักหมุดโปรเจกต์นี้ไว้ด้านบนของตัวกรอง
                    </span>
                </label>
            </form>
        </BaseModal>
    );
};

export default ProjectFormModal;
