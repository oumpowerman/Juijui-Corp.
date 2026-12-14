import React, { useState } from 'react';
import { Layers, Plus, Edit2, Trash2, Power, RotateCcw, Check, X } from 'lucide-react';
import {
    WORKSTREAM_COLOR_PALETTE,
    ProjectWorkstreamMeta,
} from '../../../../constants/projectConstants';
import {
    slugifyWorkstreamKey,
    useProjectCatalog,
} from '../../../../hooks/useProjectCatalog';

const ProjectWorkstreamMasterView: React.FC = () => {
    const {
        allWorkstreams,
        saveWorkstream,
        toggleWorkstreamActive,
        removeCustomWorkstream,
    } = useProjectCatalog();

    const [editingKey, setEditingKey] = useState<string | null>(null);
    const [editingOptionId, setEditingOptionId] = useState<string | undefined>(undefined);
    const [isEditingBuiltIn, setIsEditingBuiltIn] = useState(false);

    const [label, setLabel] = useState('');
    const [shortLabel, setShortLabel] = useState('');
    const [customKey, setCustomKey] = useState('');
    const [colorKey, setColorKey] = useState<string>('teal');
    const [isSaving, setIsSaving] = useState(false);

    const resetForm = () => {
        setEditingKey(null);
        setEditingOptionId(undefined);
        setIsEditingBuiltIn(false);
        setLabel('');
        setShortLabel('');
        setCustomKey('');
        setColorKey('teal');
    };

    const handleStartEdit = (ws: ProjectWorkstreamMeta) => {
        setEditingKey(ws.key);
        setEditingOptionId(ws.masterOptionId);
        setIsEditingBuiltIn(Boolean(ws.isBuiltIn));
        setLabel(ws.label);
        setShortLabel(ws.shortLabel);
        setCustomKey(ws.key);
        setColorKey(ws.colorKey || 'slate');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!label.trim() || isSaving) return;
        setIsSaving(true);
        try {
            const finalKey = isEditingBuiltIn
                ? editingKey || slugifyWorkstreamKey(label)
                : slugifyWorkstreamKey(customKey || shortLabel || label);

            const ok = await saveWorkstream({
                id: editingOptionId,
                key: finalKey,
                label: label.trim(),
                shortLabel: shortLabel.trim() || label.trim().slice(0, 14),
                colorKey,
                isActive: true,
            });
            if (ok) resetForm();
        } finally {
            setIsSaving(false);
        }
    };

    const activeCount = allWorkstreams.filter((w) => w.isActive !== false).length;
    const customCount = allWorkstreams.filter((w) => w.isCustom).length;

    return (
        <div className="space-y-5">
            {/* Create / Edit Card */}
            <form
                onSubmit={handleSubmit}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4"
            >
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-violet-50 border border-violet-200/70 flex items-center justify-center shrink-0">
                            <Layers className="w-4 h-4 text-violet-600" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-800 truncate">
                                {editingKey ? 'แก้ไขสายงานโปรเจกต์' : 'เพิ่มสายงานโปรเจกต์ใหม่ (Custom Workstream)'}
                            </h3>
                            <p className="text-xs text-slate-500 truncate">
                                ใช้แยกสายงานทั้ง Physical Product, ดิจิทัล และออฟไลน์ บนปฏิทินและ Pipeline Board
                            </p>
                        </div>
                    </div>
                    {editingKey && (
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

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700">
                            ชื่อสายงาน <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="text"
                            required
                            value={label}
                            onChange={(e) => setLabel(e.target.value)}
                            placeholder="เช่น นำเข้าสินค้า & ศุลกากร, 3D & Packaging"
                            className="w-full px-3 py-2 text-sm bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-violet-400"
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700">
                            ชื่อย่อบนแท็บ/ไทม์ไลน์
                        </label>
                        <input
                            type="text"
                            value={shortLabel}
                            onChange={(e) => setShortLabel(e.target.value)}
                            placeholder="เช่น Import, 3D/Pack"
                            maxLength={20}
                            className="w-full px-3 py-2 text-sm bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-violet-400"
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-700">
                            รหัสอ้างอิง (Key)
                        </label>
                        <input
                            type="text"
                            value={customKey}
                            disabled={isEditingBuiltIn}
                            onChange={(e) => setCustomKey(e.target.value.toUpperCase())}
                            placeholder="สร้างอัตโนมัติ เช่น CUSTOMS_IMPORT"
                            className="w-full px-3 py-2 text-sm font-mono bg-slate-50/70 border border-slate-200 rounded-xl text-slate-700 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-violet-400 disabled:opacity-50"
                        />
                    </div>
                </div>

                {/* Pastel Color Picker */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-slate-500 mr-1">สีประจำสายงาน:</span>
                        {WORKSTREAM_COLOR_PALETTE.map((token) => {
                            const selected = colorKey === token.key;
                            return (
                                <button
                                    key={token.key}
                                    type="button"
                                    onClick={() => setColorKey(token.key)}
                                    title={token.label}
                                    aria-label={`เลือกสี ${token.label}`}
                                    className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors ${
                                        selected
                                            ? `${token.bgClass} ring-2 ring-violet-400/50`
                                            : 'bg-white border-slate-200 hover:border-slate-300'
                                    }`}
                                >
                                    <span className={`w-3.5 h-3.5 rounded-full ${token.dotClass} flex items-center justify-center`}>
                                        {selected && <Check className="w-2.5 h-2.5 text-white" />}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    <button
                        type="submit"
                        disabled={!label.trim() || isSaving}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 shrink-0 transition-colors"
                    >
                        <Plus className="w-4 h-4" />
                        {editingKey ? 'บันทึกการแก้ไข' : 'เพิ่มสายงาน'}
                    </button>
                </div>
            </form>

            {/* List */}
            <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">
                        รายการสายงานทั้งหมดในองค์กร
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                        เปิดใช้งาน {activeCount}/{allWorkstreams.length} · สร้างเอง {customCount}
                    </span>
                </div>

                <div className="divide-y divide-slate-100">
                    {allWorkstreams.map((ws) => {
                        const isActive = ws.isActive !== false;
                        return (
                            <div
                                key={ws.key}
                                className={`px-5 py-3 flex items-center justify-between gap-3 transition-colors ${
                                    isActive ? 'bg-white hover:bg-slate-50/70' : 'bg-slate-50/70 opacity-60'
                                }`}
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${ws.dotClass}`} />
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="text-sm font-semibold text-slate-800 truncate">
                                                {ws.label}
                                            </span>
                                            <span className={`text-[11px] font-semibold shrink-0 ${ws.textClass}`}>
                                                {ws.shortLabel}
                                            </span>
                                        </div>
                                        <div className="text-[11px] text-slate-400 font-mono truncate">
                                            {ws.key} · {ws.isCustom ? 'กำหนดเองโดยองค์กร' : ws.masterOptionId ? 'ค่าเริ่มต้น (ปรับแต่งแล้ว)' : 'ค่าเริ่มต้นระบบ'}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => handleStartEdit(ws)}
                                        aria-label={`แก้ไขสายงาน ${ws.label}`}
                                        title="แก้ไขชื่อ / สี"
                                        className="p-2 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                                    >
                                        <Edit2 className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => toggleWorkstreamActive(ws)}
                                        aria-label={isActive ? 'ซ่อนสายงานนี้' : 'เปิดใช้งานสายงานนี้'}
                                        title={isActive ? 'ซ่อนสายงานนี้' : 'เปิดใช้งานสายงานนี้'}
                                        className={`p-2 rounded-lg transition-colors ${
                                            isActive
                                                ? 'text-emerald-600 hover:bg-emerald-50'
                                                : 'text-slate-400 hover:bg-slate-200/70'
                                        }`}
                                    >
                                        <Power className="w-4 h-4" />
                                    </button>
                                    {ws.masterOptionId && (
                                        <button
                                            type="button"
                                            onClick={() => removeCustomWorkstream(ws.masterOptionId!)}
                                            aria-label={ws.isBuiltIn ? 'คืนค่าเริ่มต้น' : 'ลบสายงาน'}
                                            title={ws.isBuiltIn ? 'คืนค่าเริ่มต้นระบบ' : 'ลบสายงานนี้'}
                                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                        >
                                            {ws.isBuiltIn ? (
                                                <RotateCcw className="w-4 h-4" />
                                            ) : (
                                                <Trash2 className="w-4 h-4" />
                                            )}
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default ProjectWorkstreamMasterView;
