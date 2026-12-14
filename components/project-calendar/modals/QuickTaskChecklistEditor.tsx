import React, { useState, useMemo } from 'react';
import { CheckSquare, Plus, Sparkles, Trash2, Check, BookmarkPlus, X } from 'lucide-react';
import { ProjectWorkstream, TaskChecklistItem } from '../../../types';
import { useProjectCatalog } from '../../../hooks/useProjectCatalog';
import FilterDropdown, { type FilterOption } from '../../common/FilterDropdown';

interface QuickTaskChecklistEditorProps {
    items: TaskChecklistItem[];
    onChange: (next: TaskChecklistItem[]) => void;
    activeWorkstream?: ProjectWorkstream;
}

export const QuickTaskChecklistEditor: React.FC<QuickTaskChecklistEditorProps> = ({
    items,
    onChange,
    activeWorkstream = 'GENERAL',
}) => {
    const { checklistPresets, resolveWorkstreamMeta, saveChecklistPreset } = useProjectCatalog();

    const [draftLabel, setDraftLabel] = useState('');
    const [isSavePresetOpen, setIsSavePresetOpen] = useState(false);
    const [presetNameDraft, setPresetNameDraft] = useState('');
    const [isSavingPreset, setIsSavingPreset] = useState(false);

    const activeWsMeta = useMemo(
        () => resolveWorkstreamMeta(activeWorkstream),
        [activeWorkstream, resolveWorkstreamMeta]
    );

    const stats = useMemo(() => {
        const total = items.length;
        const done = items.filter((i) => i.isDone).length;
        const percent = total > 0 ? Math.round((done / total) * 100) : 0;
        return { total, done, percent };
    }, [items]);

    const orderedPresets = useMemo(() => {
        const list = [...checklistPresets];
        list.sort((a, b) => {
            const aMatch = a.workstream === activeWorkstream ? 0 : 1;
            const bMatch = b.workstream === activeWorkstream ? 0 : 1;
            if (aMatch !== bMatch) return aMatch - bMatch;
            const aCustom = a.isCustom ? 0 : 1;
            const bCustom = b.isCustom ? 0 : 1;
            return aCustom - bCustom;
        });
        return list;
    }, [activeWorkstream, checklistPresets]);

    const quickChipPresets = useMemo(() => orderedPresets.slice(0, 3), [orderedPresets]);

    const allPresetDropdownOptions = useMemo<FilterOption[]>(
        () =>
            orderedPresets.map((preset) => {
                const ws = resolveWorkstreamMeta(preset.workstream);
                return {
                    key: preset.id,
                    label: preset.label,
                    subLabel: `${preset.isCustom ? 'ของทีม' : ws.shortLabel} · ${preset.items.length} ข้อ`,
                    icon: <span className={`w-2 h-2 rounded-full ${ws.dotClass}`} />,
                };
            }),
        [orderedPresets, resolveWorkstreamMeta]
    );

    const handleAddItem = () => {
        const clean = draftLabel.trim();
        if (!clean) return;
        onChange([
            ...items,
            {
                id: crypto.randomUUID(),
                label: clean,
                isDone: false,
            },
        ]);
        setDraftLabel('');
    };

    const handleToggleItem = (id: string) => {
        onChange(items.map((item) => (item.id === id ? { ...item, isDone: !item.isDone } : item)));
    };

    const handleRemoveItem = (id: string) => {
        onChange(items.filter((item) => item.id !== id));
    };

    const handleApplyPreset = (presetItems: readonly string[]) => {
        const existingLabels = new Set(items.map((i) => i.label.trim().toLowerCase()));
        const additions: TaskChecklistItem[] = presetItems
            .filter((lbl) => !existingLabels.has(lbl.trim().toLowerCase()))
            .map((label) => ({
                id: crypto.randomUUID(),
                label,
                isDone: false,
            }));
        if (additions.length > 0) {
            onChange([...items, ...additions]);
        }
    };

    const handleApplyPresetById = (presetId: string) => {
        const found = orderedPresets.find((p) => p.id === presetId);
        if (found) handleApplyPreset(found.items);
    };

    const handleSaveAsPreset = async () => {
        const cleanName = presetNameDraft.trim();
        if (!cleanName || items.length === 0 || isSavingPreset) return;
        setIsSavingPreset(true);
        try {
            const ok = await saveChecklistPreset({
                label: cleanName,
                workstream: activeWorkstream,
                items: items.map((i) => i.label),
            });
            if (ok) {
                setPresetNameDraft('');
                setIsSavePresetOpen(false);
            }
        } finally {
            setIsSavingPreset(false);
        }
    };

    return (
        <div className="p-3 rounded-xl border border-pink-200/75 bg-white space-y-2.5">
            {/* Header + % Progress + Save as Preset */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 min-w-0">
                    <CheckSquare className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                    <span className="text-xs font-semibold text-slate-800 truncate">
                        เช็กลิสต์ตรวจงาน / เคสเทสย่อย
                    </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    {stats.total > 0 && (
                        <>
                            <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                                {stats.done}/{stats.total} · {stats.percent}%
                            </span>
                            <button
                                type="button"
                                onClick={() => setIsSavePresetOpen((prev) => !prev)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold text-violet-700 bg-violet-50 border border-violet-200/80 hover:bg-violet-100 transition-colors"
                            >
                                <BookmarkPlus className="w-3 h-3" />
                                บันทึกเป็นชุดสำเร็จรูป
                            </button>
                        </>
                    )}
                </div>
            </div>

            {stats.total > 0 && (
                <div className="h-1.5 w-full rounded-full bg-rose-100/70 overflow-hidden">
                    <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-400 to-rose-400 transition-[width] duration-200"
                        style={{ width: `${stats.percent}%` }}
                    />
                </div>
            )}

            {/* Inline Save-as-Preset Bar */}
            {isSavePresetOpen && items.length > 0 && (
                <div className="p-2.5 rounded-xl bg-violet-50/70 border border-violet-200/80 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-violet-900">
                            เก็บ {items.length} ข้อนี้ไว้ใช้ซ้ำในองค์กร ({activeWsMeta.shortLabel})
                        </span>
                        <button
                            type="button"
                            onClick={() => setIsSavePresetOpen(false)}
                            aria-label="ปิดแถบบันทึกชุดเช็กลิสต์"
                            className="p-0.5 rounded-md text-violet-400 hover:text-violet-700"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <input
                            type="text"
                            value={presetNameDraft}
                            onChange={(e) => setPresetNameDraft(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveAsPreset();
                                }
                            }}
                            placeholder="ตั้งชื่อชุด เช่น ตรวจตัวอย่างเสื้อรอบ Final"
                            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-violet-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-violet-400"
                        />
                        <button
                            type="button"
                            onClick={handleSaveAsPreset}
                            disabled={!presetNameDraft.trim() || isSavingPreset}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-40 shrink-0 transition-colors"
                        >
                            {isSavingPreset ? 'กำลังเก็บ...' : 'บันทึก'}
                        </button>
                    </div>
                </div>
            )}

            {/* 1-Click Suggested Presets + Full Catalog Picker */}
            <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-semibold text-slate-400 inline-flex items-center gap-1 mr-0.5">
                    <Sparkles className="w-3 h-3 text-amber-500" />
                    ชุดสำเร็จรูป:
                </span>
                {quickChipPresets.map((preset) => {
                    const isSuggested = preset.workstream === activeWorkstream;
                    return (
                        <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleApplyPreset(preset.items)}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border transition-colors ${
                                isSuggested
                                    ? 'bg-violet-50 border-violet-200 text-violet-700 hover:bg-violet-100'
                                    : 'bg-slate-50 border-slate-200/80 text-slate-600 hover:bg-rose-50 hover:border-pink-200 hover:text-rose-700'
                            }`}
                        >
                            + {preset.label}
                        </button>
                    );
                })}
                {orderedPresets.length > quickChipPresets.length && (
                    <FilterDropdown
                        label={`ชุดทั้งหมด (${orderedPresets.length})`}
                        value="ALL"
                        onChange={(val) => {
                            if (val && val !== 'ALL') handleApplyPresetById(val);
                        }}
                        options={allPresetDropdownOptions}
                        showAllOption={false}
                        clearable={false}
                        searchable
                        usePortal
                        portalZIndexClass="z-[75]"
                        size="sm"
                        accent="pastel"
                        panelWidthClass="w-72"
                        buttonClassName="h-6 px-2 text-[10px] rounded-lg"
                    />
                )}
            </div>

            {/* Checklist Items */}
            {items.length > 0 && (
                <div className="max-h-40 overflow-y-auto ultra-slim-scroll space-y-1 pr-0.5">
                    {items.map((item) => (
                        <div
                            key={item.id}
                            className={`group flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                                item.isDone
                                    ? 'bg-emerald-50/45 border-emerald-200/70 text-slate-400'
                                    : 'bg-rose-50/20 border-pink-100/80 text-slate-700 hover:border-pink-200'
                            }`}
                        >
                            <button
                                type="button"
                                onClick={() => handleToggleItem(item.id)}
                                aria-label={item.isDone ? 'ยกเลิกทำเครื่องหมายเสร็จ' : 'ทำเครื่องหมายเสร็จ'}
                                className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                    item.isDone
                                        ? 'bg-emerald-500 border-emerald-500 text-white'
                                        : 'bg-white border-pink-300 text-transparent hover:border-violet-400'
                                }`}
                            >
                                <Check className="w-3 h-3" />
                            </button>
                            <span
                                onClick={() => handleToggleItem(item.id)}
                                className={`flex-1 min-w-0 leading-snug cursor-pointer select-none ${
                                    item.isDone ? 'line-through' : ''
                                }`}
                            >
                                {item.label}
                            </span>
                            <button
                                type="button"
                                onClick={() => handleRemoveItem(item.id)}
                                aria-label="ลบรายการย่อย"
                                className="p-1 rounded-md text-slate-300 hover:text-rose-600 hover:bg-rose-50 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0"
                            >
                                <Trash2 className="w-3 h-3" />
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* Add New Item */}
            <div className="flex items-center gap-1.5">
                <input
                    type="text"
                    value={draftLabel}
                    onChange={(e) => setDraftLabel(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddItem();
                        }
                    }}
                    placeholder="เพิ่มเคสตรวจ เช่น ตรวจสี Pantone, ตรวจ QC ล็อตผลิต, เทส PromptPay..."
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-rose-50/25 border border-pink-200/75 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-violet-400"
                />
                <button
                    type="button"
                    onClick={handleAddItem}
                    disabled={!draftLabel.trim()}
                    aria-label="เพิ่มรายการเช็กลิสต์"
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-violet-50 border border-violet-200 text-violet-700 hover:bg-violet-100 disabled:opacity-40 inline-flex items-center gap-1 shrink-0 transition-colors"
                >
                    <Plus className="w-3.5 h-3.5" />
                    เพิ่ม
                </button>
            </div>
        </div>
    );
};

export default QuickTaskChecklistEditor;
