import React, { useMemo, useState } from 'react';
import { CheckSquare, Copy, Edit2, Plus, Trash2, X } from 'lucide-react';
import { ProjectWorkstream } from '../../../../types';
import { PROJECT_CHECKLIST_PRESETS } from '../../../../constants/projectConstants';
import {
    parseChecklistPresetItems,
    useProjectCatalog,
} from '../../../../hooks/useProjectCatalog';
import FilterDropdown, { type FilterOption } from '../../../common/FilterDropdown';

const ProjectChecklistPresetMasterView: React.FC = () => {
    const {
        workstreams,
        customChecklistOptions,
        resolveWorkstreamMeta,
        saveChecklistPreset,
        removeChecklistPreset,
    } = useProjectCatalog();

    const [editingId, setEditingId] = useState<string | undefined>(undefined);
    const [label, setLabel] = useState('');
    const [workstream, setWorkstream] = useState<ProjectWorkstream>('PRODUCTION_QC');
    const [itemsText, setItemsText] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const workstreamDropdownOptions = useMemo<FilterOption[]>(
        () =>
            workstreams.map((ws) => ({
                key: ws.key,
                label: ws.label,
                icon: <span className={`w-2.5 h-2.5 rounded-full ${ws.dotClass}`} />,
            })),
        [workstreams]
    );

    const resetForm = () => {
        setEditingId(undefined);
        setLabel('');
        setWorkstream('PRODUCTION_QC');
        setItemsText('');
    };

    const parsedPreviewItems = useMemo(
        () =>
            itemsText
                .split('\n')
                .map((line) => line.replace(/^[-•*]\s*/, '').trim())
                .filter(Boolean),
        [itemsText]
    );

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!label.trim() || parsedPreviewItems.length === 0 || isSaving) return;
        setIsSaving(true);
        try {
            const ok = await saveChecklistPreset({
                id: editingId,
                label: label.trim(),
                workstream,
                items: parsedPreviewItems,
            });
            if (ok) resetForm();
        } finally {
            setIsSaving(false);
        }
    };

    const handleEditCustom = (optionId: string) => {
        const target = customChecklistOptions.find((o) => o.id === optionId);
        if (!target) return;
        setEditingId(target.id);
        setLabel(target.label);
        setWorkstream((target.parentKey || 'GENERAL') as ProjectWorkstream);
        setItemsText(parseChecklistPresetItems(target.description).join('\n'));
    };

    const handleCloneBuiltIn = (presetLabel: string, presetWs: ProjectWorkstream, items: readonly string[]) => {
        setEditingId(undefined);
        setLabel(`${presetLabel} (ฉบับทีมเรา)`);
        setWorkstream(presetWs);
        setItemsText(items.join('\n'));
    };

    return (
        <div className="space-y-5">
            {/* Create / Edit Preset Card */}
            <form
                onSubmit={handleSubmit}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4"
            >
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200/70 flex items-center justify-center shrink-0">
                            <CheckSquare className="w-4 h-4 text-emerald-600" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-800 truncate">
                                {editingId ? 'แก้ไขชุดเช็กลิสต์สำเร็จรูป' : 'สร้างชุดเช็กลิสต์สำเร็จรูป (Reusable Checklist Preset)'}
                            </h3>
                            <p className="text-xs text-slate-500 truncate">
                                กดใช้ซ้ำได้ในคลิกเดียวจากหน้าสร้าง/แก้ไขงานโปรเจกต์ทุกโปรเจกต์
                            </p>
                        </div>
                    </div>
                    {editingId && (
                        <button
                            type="button"
                            onClick={resetForm}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100 transition-colors"
                        >
                            <X className="w-3.5 h-3.5" />
                            ยกเลิกแก้ไข
                        </button>
                    )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700">
                            ชื่อชุดเช็กลิสต์ <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="text"
                            required
                            value={label}
                            onChange={(e) => setLabel(e.target.value)}
                            placeholder="เช่น ตรวจกล่องแพ็กเกจจิ้งก่อนส่งโรงพิมพ์"
                            className="w-full px-3 py-2 text-sm bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-violet-400"
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700">
                            สายงานที่แนะนำ (แสดงขึ้นต้นอัตโนมัติ)
                        </label>
                        <FilterDropdown
                            label="เลือกสายงาน"
                            options={workstreamDropdownOptions}
                            value={workstream}
                            onChange={(val) => {
                                if (val && val !== 'ALL') setWorkstream(val as ProjectWorkstream);
                            }}
                            showAllOption={false}
                            clearable={false}
                            searchable
                            usePortal
                            size="sm"
                            accent="pastel"
                            panelWidthClass="w-72"
                            buttonClassName="w-full rounded-xl min-h-[38px]"
                        />
                    </div>
                </div>

                <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-semibold text-slate-700">
                            รายการตรวจย่อย (ขึ้นบรรทัดใหม่เพื่อแยกแต่ละข้อ) <span className="text-rose-500">*</span>
                        </label>
                        <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                            {parsedPreviewItems.length} รายการ
                        </span>
                    </div>
                    <textarea
                        rows={5}
                        required
                        value={itemsText}
                        onChange={(e) => setItemsText(e.target.value)}
                        placeholder={
                            'ตรวจขนาดและสี Pantone เทียบกับตัวอย่าง\nตรวจบาร์โค้ดสแกนติดจริง\nตรวจจำนวนครบตามใบสั่งซื้อ (PO)'
                        }
                        className="w-full px-3 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-violet-400 resize-y"
                    />
                </div>

                <div className="flex justify-end">
                    <button
                        type="submit"
                        disabled={!label.trim() || parsedPreviewItems.length === 0 || isSaving}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
                    >
                        <Plus className="w-4 h-4" />
                        {editingId ? 'บันทึกการแก้ไขชุดเช็กลิสต์' : 'บันทึกชุดเช็กลิสต์'}
                    </button>
                </div>
            </form>

            {/* Organization Custom Presets */}
            <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">
                        ชุดเช็กลิสต์ขององค์กร (Custom Presets)
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                        {customChecklistOptions.length} ชุด
                    </span>
                </div>

                {customChecklistOptions.length === 0 ? (
                    <div className="px-5 py-8 text-center text-xs text-slate-400">
                        ยังไม่มีชุดเช็กลิสต์ที่องค์กรสร้างเอง — สามารถสร้างด้านบน คัดลอกจากชุดมาตรฐานด้านล่าง หรือกดบันทึกจากหน้างานได้ทันที
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {customChecklistOptions.map((opt) => {
                            const items = parseChecklistPresetItems(opt.description);
                            const wsMeta = resolveWorkstreamMeta(opt.parentKey);
                            return (
                                <div key={opt.id} className="px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-sm font-semibold text-slate-800">
                                                {opt.label}
                                            </span>
                                            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${wsMeta.textClass}`}>
                                                <span className={`w-1.5 h-1.5 rounded-full ${wsMeta.dotClass}`} />
                                                {wsMeta.shortLabel}
                                            </span>
                                            <span className="text-[11px] text-slate-400 tabular-nums">
                                                · {items.length} ข้อ
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-500 line-clamp-2">
                                            {items.join(' · ')}
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => handleEditCustom(opt.id)}
                                            aria-label={`แก้ไขชุด ${opt.label}`}
                                            className="p-2 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                                        >
                                            <Edit2 className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => removeChecklistPreset(opt.id)}
                                            aria-label={`ลบชุด ${opt.label}`}
                                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Built-in Standard Presets (Cloneable) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">
                        ชุดเช็กลิสต์มาตรฐานระบบ (Physical Product + Digital)
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                        {PROJECT_CHECKLIST_PRESETS.length} ชุด
                    </span>
                </div>

                <div className="divide-y divide-slate-100">
                    {PROJECT_CHECKLIST_PRESETS.map((preset) => {
                        const wsMeta = resolveWorkstreamMeta(preset.workstream);
                        return (
                            <div key={preset.id} className="px-5 py-3 flex items-start justify-between gap-3">
                                <div className="min-w-0 space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-sm font-semibold text-slate-700">
                                            {preset.label}
                                        </span>
                                        <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${wsMeta.textClass}`}>
                                            <span className={`w-1.5 h-1.5 rounded-full ${wsMeta.dotClass}`} />
                                            {wsMeta.shortLabel}
                                        </span>
                                        <span className="text-[11px] text-slate-400 tabular-nums">
                                            · {preset.items.length} ข้อ
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-400 line-clamp-1">
                                        {preset.items.join(' · ')}
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => handleCloneBuiltIn(preset.label, preset.workstream, preset.items)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 shrink-0 transition-colors"
                                >
                                    <Copy className="w-3.5 h-3.5" />
                                    คัดลอกไปปรับแต่ง
                                </button>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default ProjectChecklistPresetMasterView;
