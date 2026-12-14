import React from 'react';
import { Layers, Loader2, Plus, Sparkles, ArrowRight } from 'lucide-react';
import {
    WORKSPACE_PHASE_PACKS,
    type WorkspacePhasePack,
} from '../../../../constants/projectWorkspacePresets';

interface WorkspacePhasesEmptyStateProps {
    projectCategory?: string;
    applyingPackKey: string | null;
    isMissingEnterpriseTables?: boolean;
    onApplyPack: (pack: WorkspacePhasePack) => void;
    onQuickCreateTask: () => void;
}

const isPackRecommendedForCategory = (packKey: string, category?: string): boolean => {
    const cat = (category || '').toUpperCase();
    if (!cat) return false;
    if (packKey === 'BOARDGAME_PACKAGING') return cat === 'PACKAGING' || cat === 'PRODUCT';
    if (packKey === 'MERCHANDISE') return cat === 'MERCHANDISE';
    if (packKey === 'SKINCARE_FOOD') return cat === 'SKINCARE_FOOD';
    if (packKey === 'WEB_APP_ECOM') return cat === 'WEB_GAME' || cat === 'ECOMMERCE_IMPORT';
    if (packKey === 'EVENT_CAMPAIGN') return cat === 'EVENT' || cat === 'CAMPAIGN';
    return false;
};

export const WorkspacePhasesEmptyState: React.FC<WorkspacePhasesEmptyStateProps> = ({
    projectCategory,
    applyingPackKey,
    isMissingEnterpriseTables = false,
    onApplyPack,
    onQuickCreateTask,
}) => {
    const sortedPacks = [...WORKSPACE_PHASE_PACKS].sort((a, b) => {
        const recA = isPackRecommendedForCategory(a.key, projectCategory) ? 1 : 0;
        const recB = isPackRecommendedForCategory(b.key, projectCategory) ? 1 : 0;
        return recB - recA;
    });

    return (
        <div className="flex-1 flex flex-col justify-between gap-4 p-4 sm:p-5 rounded-2xl border border-dashed border-pink-200/90 bg-white/85">
            {/* Top intro header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-pink-100/80">
                <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-pink-50 border border-pink-200/70 text-pink-500 flex items-center justify-center shrink-0">
                        <Layers className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-800">
                            เริ่มต้นวางโครงสร้างเฟสงานของโปรเจกต์นี้
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                            เลือกชุดเฟสแนะนำด้านล่างเพื่อเติมโครงสร้างงานอัตโนมัติในคลิกเดียว หรือพิมพ์เพิ่มเองด้านบน
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={onQuickCreateTask}
                    className="min-h-[38px] px-3.5 py-2 rounded-xl bg-pink-500 hover:bg-pink-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                >
                    <Plus className="w-3.5 h-3.5" />
                    เพิ่มงานแรกเลย
                </button>
            </div>

            {/* 1-Click Industry Phase Packs Grid */}
            <div className="flex-1 flex flex-col justify-center space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                        <Sparkles className="w-3.5 h-3.5 text-violet-500" />
                        ชุดเฟสงานแนะนำตามสายงาน (กด 1 ครั้งสร้างครบ 4 เฟส)
                    </span>
                    {isMissingEnterpriseTables && (
                        <span className="text-[11px] font-semibold text-amber-600">
                            ต้องรัน Migration ตารางเฟสก่อนบันทึก
                        </span>
                    )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {sortedPacks.map((pack) => {
                        const isRecommended = isPackRecommendedForCategory(pack.key, projectCategory);
                        const isApplying = applyingPackKey === pack.key;
                        const isDisabled = Boolean(applyingPackKey) || isMissingEnterpriseTables;

                        return (
                            <button
                                key={pack.key}
                                type="button"
                                disabled={isDisabled}
                                onClick={() => onApplyPack(pack)}
                                className={`group text-left p-3.5 rounded-2xl border transition-colors flex flex-col justify-between gap-2.5 disabled:opacity-55 ${
                                    isRecommended
                                        ? 'border-violet-300 bg-violet-50/40 hover:bg-violet-50/80'
                                        : 'border-pink-100/90 bg-rose-50/20 hover:bg-rose-50/60 hover:border-pink-200'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-xs font-bold text-slate-800 group-hover:text-rose-900">
                                                {pack.label}
                                            </span>
                                            {isRecommended && (
                                                <span className="px-1.5 py-0.5 rounded-md bg-violet-100 text-violet-700 text-[10px] font-bold">
                                                    ตรงสายงาน
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                                            {pack.subtitle}
                                        </p>
                                    </div>

                                    <span className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-pink-200/80 text-[11px] font-semibold text-rose-700 group-hover:bg-pink-500 group-hover:text-white group-hover:border-pink-500 transition-colors">
                                        {isApplying ? (
                                            <>
                                                <Loader2 className="w-3 h-3 animate-spin" />
                                                กำลังสร้าง...
                                            </>
                                        ) : (
                                            <>
                                                ใช้ชุดนี้
                                                <ArrowRight className="w-3 h-3" />
                                            </>
                                        )}
                                    </span>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-slate-600">
                                    {pack.phases.map((phaseTitle) => (
                                        <span key={phaseTitle} className="truncate">
                                            · {phaseTitle}
                                        </span>
                                    ))}
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default WorkspacePhasesEmptyState;
