import React, { useMemo, useState } from 'react';
import {
    Check,
    Edit2,
    Plus,
    SlidersHorizontal,
    Sparkles,
    Trash2,
    X,
} from 'lucide-react';
import { Project, ProjectCustomSpec, ProjectFormInput } from '../../../../types/project';
import {
    PROJECT_SPEC_STARTER_PACKS,
    ProjectSpecStarterPack,
} from '../../../../constants/projectConstants';
import FilterDropdown, { type FilterOption } from '../../../common/FilterDropdown';

interface WorkspaceCustomSpecsCardProps {
    project: Project;
    onUpdateProject: (id: string, input: Partial<ProjectFormInput>) => Promise<boolean | Project | null>;
}

export const WorkspaceCustomSpecsCard: React.FC<WorkspaceCustomSpecsCardProps> = ({
    project,
    onUpdateProject,
}) => {
    const specs = project.customSpecs || [];

    const [editingId, setEditingId] = useState<string | null>(null);
    const [editLabel, setEditLabel] = useState('');
    const [editValue, setEditValue] = useState('');
    const [editGroup, setEditGroup] = useState('');

    const [newLabel, setNewLabel] = useState('');
    const [newValue, setNewValue] = useState('');
    const [newGroup, setNewGroup] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const orderedStarterPacks = useMemo(() => {
        const list = [...PROJECT_SPEC_STARTER_PACKS];
        list.sort((a, b) => {
            const aMatch = a.categoryHint === project.category ? 0 : 1;
            const bMatch = b.categoryHint === project.category ? 0 : 1;
            return aMatch - bMatch;
        });
        return list;
    }, [project.category]);

    const starterPackOptions = useMemo<FilterOption[]>(
        () =>
            orderedStarterPacks.map((pack) => ({
                key: pack.id,
                label: pack.label,
                subLabel: `${pack.fields.length} ช่อง · ${pack.description}`,
            })),
        [orderedStarterPacks]
    );

    const persistSpecs = async (next: ProjectCustomSpec[]) => {
        setIsSaving(true);
        try {
            await onUpdateProject(project.id, { customSpecs: next });
        } finally {
            setIsSaving(false);
        }
    };

    const handleApplyStarterPack = async (pack: ProjectSpecStarterPack) => {
        const existingLabels = new Set(specs.map((s) => s.label.trim().toLowerCase()));
        const additions: ProjectCustomSpec[] = pack.fields
            .filter((f) => !existingLabels.has(f.label.trim().toLowerCase()))
            .map((f) => ({
                id: crypto.randomUUID(),
                label: f.label,
                value: '',
                group: f.group,
            }));
        if (additions.length === 0) return;
        await persistSpecs([...specs, ...additions]);
    };

    const handleApplyPackById = (packId: string) => {
        const found = orderedStarterPacks.find((p) => p.id === packId);
        if (found) {
            void handleApplyStarterPack(found);
        }
    };

    const handleAddSpec = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newLabel.trim() || isSaving) return;
        const created: ProjectCustomSpec = {
            id: crypto.randomUUID(),
            label: newLabel.trim(),
            value: newValue.trim(),
            group: newGroup.trim() || undefined,
        };
        await persistSpecs([...specs, created]);
        setNewLabel('');
        setNewValue('');
        setNewGroup('');
    };

    const handleStartEdit = (spec: ProjectCustomSpec) => {
        setEditingId(spec.id);
        setEditLabel(spec.label);
        setEditValue(spec.value);
        setEditGroup(spec.group || '');
    };

    const handleCommitEdit = async () => {
        if (!editingId || !editLabel.trim() || isSaving) return;
        const next = specs.map((s) =>
            s.id === editingId
                ? {
                      ...s,
                      label: editLabel.trim(),
                      value: editValue.trim(),
                      group: editGroup.trim() || undefined,
                  }
                : s
        );
        await persistSpecs(next);
        setEditingId(null);
    };

    const handleRemoveSpec = async (specId: string) => {
        if (isSaving) return;
        const next = specs.filter((s) => s.id !== specId);
        if (editingId === specId) setEditingId(null);
        await persistSpecs(next);
    };

    const filledCount = specs.filter((s) => s.value.trim().length > 0).length;

    return (
        <div className="p-3.5 rounded-2xl border border-pink-100/90 bg-white space-y-3">
            {/* Header + Starter Pack Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                    <h4 className="text-xs font-bold text-slate-800 truncate">
                        ข้อมูลจำเพาะโปรเจกต์ (Custom Specs)
                    </h4>
                    {specs.length > 0 && (
                        <span className="text-[11px] font-medium text-slate-400 tabular-nums shrink-0">
                            · กรอกแล้ว {filledCount}/{specs.length}
                        </span>
                    )}
                </div>

                <div className="shrink-0">
                    <FilterDropdown
                        label="เติมชุดแนะนำตามสายงาน"
                        value="ALL"
                        onChange={(val) => {
                            if (val && val !== 'ALL') handleApplyPackById(val);
                        }}
                        options={starterPackOptions}
                        icon={<Sparkles className="w-3.5 h-3.5 text-amber-500" />}
                        showAllOption={false}
                        clearable={false}
                        searchable={false}
                        usePortal
                        portalZIndexClass="z-[75]"
                        size="sm"
                        accent="pastel"
                        panelWidthClass="w-80"
                        buttonClassName="h-7 px-2.5 text-[11px] rounded-xl"
                    />
                </div>
            </div>

            {/* Specs Grid or Empty Starter Pack Prompt */}
            {specs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-pink-200/80 bg-rose-50/20 p-3.5 space-y-2.5">
                    <p className="text-xs text-slate-500 leading-relaxed">
                        ยังไม่มีช่องข้อมูลจำเพาะ เลือกชุดแนะนำตามสายงานด้านล่างเพื่อสร้างช่องกรอก (เช่น SKU, MOQ, ต้นทุน, เลข อย., ขนาดกล่อง หรือ URL) ในคลิกเดียว
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                        {orderedStarterPacks.slice(0, 4).map((pack, idx) => (
                            <button
                                key={pack.id}
                                type="button"
                                disabled={isSaving}
                                onClick={() => handleApplyStarterPack(pack)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors disabled:opacity-50 ${
                                    idx === 0
                                        ? 'bg-violet-50 border-violet-200 text-violet-700 hover:bg-violet-100'
                                        : 'bg-white border-pink-100 text-slate-600 hover:bg-rose-50 hover:border-pink-200'
                                }`}
                            >
                                + {pack.label}
                            </button>
                        ))}
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {specs.map((spec) => {
                        const isEditing = editingId === spec.id;
                        if (isEditing) {
                            return (
                                <div
                                    key={spec.id}
                                    className="p-2.5 rounded-xl border border-violet-300 bg-violet-50/35 space-y-2 sm:col-span-2"
                                >
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        <input
                                            type="text"
                                            value={editLabel}
                                            onChange={(e) => setEditLabel(e.target.value)}
                                            placeholder="ชื่อช่องข้อมูล"
                                            className="px-2.5 py-1.5 text-xs bg-white border border-violet-200 rounded-lg text-slate-800 focus:outline-none focus:border-violet-400"
                                        />
                                        <input
                                            type="text"
                                            value={editValue}
                                            onChange={(e) => setEditValue(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    void handleCommitEdit();
                                                }
                                            }}
                                            placeholder="ค่าข้อมูล เช่น 500 ชิ้น · 145 บาท"
                                            className="px-2.5 py-1.5 text-xs bg-white border border-violet-200 rounded-lg text-slate-800 focus:outline-none focus:border-violet-400"
                                        />
                                        <input
                                            type="text"
                                            value={editGroup}
                                            onChange={(e) => setEditGroup(e.target.value)}
                                            placeholder="กลุ่ม (ไม่บังคับ) เช่น การผลิต"
                                            className="px-2.5 py-1.5 text-xs bg-white border border-violet-200 rounded-lg text-slate-800 focus:outline-none focus:border-violet-400"
                                        />
                                    </div>
                                    <div className="flex justify-end gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setEditingId(null)}
                                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:bg-white inline-flex items-center gap-1"
                                        >
                                            <X className="w-3 h-3" />
                                            ยกเลิก
                                        </button>
                                        <button
                                            type="button"
                                            disabled={!editLabel.trim() || isSaving}
                                            onClick={() => void handleCommitEdit()}
                                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-45 inline-flex items-center gap-1"
                                        >
                                            <Check className="w-3 h-3" />
                                            บันทึก
                                        </button>
                                    </div>
                                </div>
                            );
                        }

                        return (
                            <div
                                key={spec.id}
                                className="group flex items-start justify-between gap-2 px-3 py-2 rounded-xl border border-pink-100/80 bg-rose-50/20 hover:bg-rose-50/45 hover:border-pink-200/80 transition-colors"
                            >
                                <button
                                    type="button"
                                    onClick={() => handleStartEdit(spec)}
                                    className="min-w-0 flex-1 text-left space-y-0.5"
                                >
                                    <div className="flex items-center gap-1.5 min-w-0 text-[11px] text-slate-500">
                                        <span className="truncate font-medium">{spec.label}</span>
                                        {spec.group && (
                                            <span className="text-[10px] text-slate-400 shrink-0">
                                                · {spec.group}
                                            </span>
                                        )}
                                    </div>
                                    <div
                                        className={`text-xs truncate tabular-nums ${
                                            spec.value.trim()
                                                ? 'font-semibold text-slate-800'
                                                : 'text-slate-400 italic'
                                        }`}
                                    >
                                        {spec.value.trim() || 'คลิกเพื่อกรอกข้อมูล...'}
                                    </div>
                                </button>

                                <div className="flex items-center gap-0.5 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                    <button
                                        type="button"
                                        onClick={() => handleStartEdit(spec)}
                                        aria-label={`แก้ไข ${spec.label}`}
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-violet-600 hover:bg-white transition-colors"
                                    >
                                        <Edit2 className="w-3 h-3" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => void handleRemoveSpec(spec.id)}
                                        aria-label={`ลบ ${spec.label}`}
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white transition-colors"
                                    >
                                        <Trash2 className="w-3 h-3" />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Add Custom Spec Row */}
            <form
                onSubmit={handleAddSpec}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-pink-100/60"
            >
                <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="ชื่อข้อมูล เช่น MOQ, เลข อย., ขนาดกล่อง"
                    className="sm:col-span-4 px-3 py-1.5 min-h-[34px] rounded-xl border border-pink-200/80 bg-rose-50/25 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-violet-400 outline-none"
                />
                <input
                    type="text"
                    value={newValue}
                    onChange={(e) => setNewValue(e.target.value)}
                    placeholder="รายละเอียด / ค่าข้อมูล"
                    className="sm:col-span-4 px-3 py-1.5 min-h-[34px] rounded-xl border border-pink-200/80 bg-rose-50/25 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-violet-400 outline-none"
                />
                <input
                    type="text"
                    value={newGroup}
                    onChange={(e) => setNewGroup(e.target.value)}
                    placeholder="กลุ่ม (ไม่บังคับ)"
                    className="sm:col-span-2 px-3 py-1.5 min-h-[34px] rounded-xl border border-pink-200/80 bg-rose-50/25 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-violet-400 outline-none"
                />
                <button
                    type="submit"
                    disabled={isSaving || !newLabel.trim()}
                    className="sm:col-span-2 min-h-[34px] px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold flex items-center justify-center gap-1 transition-colors disabled:opacity-45"
                >
                    <Plus className="w-3.5 h-3.5" />
                    เพิ่มช่อง
                </button>
            </form>
        </div>
    );
};

export default WorkspaceCustomSpecsCard;
