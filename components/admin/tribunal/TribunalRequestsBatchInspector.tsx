import React from 'react';
import { TribunalReport, User } from '../../../types';
import { motion } from 'framer-motion';
import {
    Layers,
    ArrowLeft,
    CheckCircle,
    XCircle,
    AlertCircle,
    Loader2,
    X,
    ShieldAlert
} from 'lucide-react';
import { useGameConfig } from '../../../context/GameConfigContext';

interface TribunalRequestsBatchInspectorProps {
    selectedReports: TribunalReport[];
    allUsers: User[];
    feedback: string;
    setFeedback: (val: string) => void;
    feedbackTemplates: { label: string; text: string }[];
    isProcessingBatch: boolean;
    onRemoveItem: (id: string) => void;
    onClearSelection: () => void;
    onBackMobile?: () => void;
    onBatchResolve: (decision: 'APPROVE' | 'REJECT') => void;
}

const CATEGORY_BADGES: Record<string, { label: string; color: string }> = {
    toilet: { label: '🚽 สุขา', color: 'bg-slate-100 text-slate-700 border-slate-200/70' },
    kitchen: { label: '🍽️ ของกิน/ครัว', color: 'bg-amber-50 text-amber-700 border-amber-200/70' },
    behavior: { label: '🗣️ พฤติกรรม', color: 'bg-orange-50 text-orange-700 border-orange-200/70' },
    property: { label: '🔨 ของพัง', color: 'bg-rose-50 text-rose-700 border-rose-200/70' },
    other: { label: '📝 อื่นๆ', color: 'bg-slate-100 text-slate-700 border-slate-200/70' }
};

const TribunalRequestsBatchInspector: React.FC<TribunalRequestsBatchInspectorProps> = ({
    selectedReports,
    allUsers,
    feedback,
    setFeedback,
    feedbackTemplates,
    isProcessingBatch,
    onRemoveItem,
    onClearSelection,
    onBackMobile,
    onBatchResolve,
}) => {
    const { config } = useGameConfig();

    const tCfg = config?.TRIBUNAL_CONFIG || {
        reward_hp: 10,
        reward_points: 50,
        penalty_hp: 20,
        false_report_penalty_hp: 15
    };

    const getUserName = (uid: string) => {
        return allUsers.find((u) => u.id === uid)?.name || 'ผู้ใช้งานภายนอก';
    };

    const getUserPhoto = (uid: string) => {
        return allUsers.find((u) => u.id === uid)?.avatarUrl;
    };

    return (
        <div className="bg-slate-50/60 flex flex-col min-h-0 h-full text-left">
            <motion.div
                key="tribunal-batch-inspector"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] as const }}
                className="flex-1 flex flex-col min-h-0 h-full"
            >
                {/* Mobile Back Bar */}
                {onBackMobile && (
                    <div className="lg:hidden px-4 py-2.5 bg-white border-b border-slate-200/80 flex items-center justify-between shrink-0">
                        <button
                            type="button"
                            onClick={onBackMobile}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800 py-1"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            กลับไปเลือกคดีเพิ่ม
                        </button>
                        <span className="text-[11px] text-slate-400 font-medium">จัดการแบบกลุ่ม</span>
                    </div>
                )}

                {/* Scrollable Body */}
                <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                    {/* Batch Header Summary */}
                    <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200/80">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-200/80 flex items-center justify-center text-indigo-600 shrink-0">
                                <Layers className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h3 className="text-sm text-slate-800 font-bold">
                                        สรุปการตัดสินแบบกลุ่ม
                                    </h3>
                                    <span className="px-2 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-bold tabular-nums">
                                        {selectedReports.length} คดี
                                    </span>
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    คำตัดสินและเหตุผลด้านล่างจะถูกใช้ร่วมกันกับทุกคดีรอตัดสินที่เลือกไว้
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={onClearSelection}
                            disabled={isProcessingBatch}
                            className="text-xs font-semibold text-slate-500 hover:text-rose-600 transition-colors shrink-0 whitespace-nowrap disabled:opacity-50"
                        >
                            ล้างที่เลือก
                        </button>
                    </div>

                    {/* Gamification Impact Notice */}
                    <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-2.5">
                        <h4 className="text-xs text-slate-700 font-bold flex items-center gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            ผลกระทบต่อค่าพลังต่อคดี (Gamification Impact)
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                            <div className="p-2.5 bg-emerald-50/50 border border-emerald-200/70 rounded-xl text-slate-600 tabular-nums">
                                <span className="font-bold text-emerald-700 block mb-0.5">
                                    อนุมัติฟ้องทั้งหมด
                                </span>
                                ผู้ฟ้อง +{tCfg.reward_hp} HP, +{tCfg.reward_points} JP · ผู้ถูกฟ้อง -{tCfg.penalty_hp} HP
                            </div>
                            <div className="p-2.5 bg-rose-50/50 border border-rose-200/70 rounded-xl text-slate-600 tabular-nums">
                                <span className="font-bold text-rose-700 block mb-0.5">
                                    ปัดตก / ฟ้องเท็จทั้งหมด
                                </span>
                                ผู้ฟ้องเท็จ -{tCfg.false_report_penalty_hp} HP · ผู้ถูกฟ้องไม่มีผลกระทบ
                            </div>
                        </div>
                    </div>

                    {/* Selected Cases List */}
                    <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-700">
                                รายการคดีที่เลือกไว้
                            </span>
                            <span className="text-[11px] text-slate-400 font-medium tabular-nums">
                                {selectedReports.length} คดี
                            </span>
                        </div>

                        <div className="divide-y divide-slate-100 max-h-[260px] overflow-y-auto overscroll-contain">
                            {selectedReports.map((rep) => {
                                const reporterName = rep.is_anonymous
                                    ? 'สมาชิกไม่ประสงค์ออกนาม'
                                    : getUserName(rep.reporter_id);
                                const reporterPhoto = rep.is_anonymous
                                    ? undefined
                                    : getUserPhoto(rep.reporter_id);
                                const targetName = rep.target_id ? getUserName(rep.target_id) : null;
                                const cat = CATEGORY_BADGES[rep.category] || {
                                    label: `🏷️ ${rep.category}`,
                                    color: 'bg-indigo-50 text-indigo-700 border-indigo-200/70'
                                };

                                return (
                                    <div
                                        key={rep.id}
                                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors"
                                    >
                                        <div className="flex items-center gap-3 min-w-0 flex-1">
                                            {reporterPhoto ? (
                                                <img
                                                    src={reporterPhoto}
                                                    alt={reporterName}
                                                    referrerPolicy="no-referrer"
                                                    className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                                                />
                                            ) : (
                                                <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 text-xs font-bold shrink-0">
                                                    {rep.is_anonymous ? '🕵️' : reporterName.charAt(0)}
                                                </div>
                                            )}

                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-xs font-bold text-slate-800 truncate max-w-[140px]">
                                                        {reporterName}
                                                    </span>
                                                    <span className={`text-[10px] px-2 py-0.5 rounded-md border font-semibold shrink-0 ${cat.color}`}>
                                                        {cat.label}
                                                    </span>
                                                    {targetName && (
                                                        <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md bg-rose-50 border border-rose-200/70 text-rose-700 font-semibold truncate max-w-[130px]">
                                                            <ShieldAlert className="w-3 h-3 shrink-0" />
                                                            {targetName}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-slate-500 mt-1 line-clamp-1 italic">
                                                    "{rep.description || 'ไม่มีรายละเอียดเพิ่มเติม'}"
                                                </p>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => onRemoveItem(rep.id)}
                                            disabled={isProcessingBatch}
                                            aria-label="นำคดีนี้ออกจากกลุ่ม"
                                            title="นำออกจากรายการที่เลือก"
                                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0 disabled:opacity-50"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Shared Verdict Feedback Panel */}
                    <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-2.5">
                        <label className="block text-xs font-bold text-slate-700">
                            บันทึกเหตุผลประกอบคำตัดสินแบบกลุ่ม
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                            {feedbackTemplates.map((tpl, idx) => {
                                const isActive = feedback === tpl.text;
                                return (
                                    <button
                                        key={idx}
                                        type="button"
                                        disabled={isProcessingBatch}
                                        onClick={() => setFeedback(isActive ? '' : tpl.text)}
                                        className={`px-2.5 py-1 border text-[11px] rounded-xl text-left transition-colors ${
                                            isActive
                                                ? 'bg-indigo-50 border-indigo-300 text-indigo-800 font-semibold'
                                                : 'bg-slate-50 hover:bg-indigo-50/50 border-slate-200 text-slate-600 hover:text-indigo-700'
                                        }`}
                                    >
                                        {tpl.label}
                                    </button>
                                );
                            })}
                        </div>
                        <textarea
                            value={feedback}
                            onChange={(e) => setFeedback(e.target.value)}
                            disabled={isProcessingBatch}
                            placeholder="เลือกข้อความด้านบน หรือพิมพ์เหตุผลประกอบคำตัดสินทั้งกลุ่ม (หากเว้นว่างจะใช้ข้อความมาตรฐาน)..."
                            className="w-full px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-300 resize-none h-20"
                        />
                    </div>
                </div>

                {/* Single Unified Batch Footer */}
                <div className="px-4 sm:px-6 py-3.5 bg-white border-t border-slate-200/80 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 shrink-0 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                    <button
                        type="button"
                        onClick={onClearSelection}
                        disabled={isProcessingBatch}
                        className="hidden lg:inline-flex px-3.5 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs text-slate-600 hover:text-slate-900 transition-colors font-semibold disabled:opacity-50"
                    >
                        ยกเลิกการเลือก
                    </button>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto sm:justify-end">
                        <button
                            type="button"
                            onClick={() => onBatchResolve('REJECT')}
                            disabled={isProcessingBatch}
                            className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-xl text-xs transition-colors font-bold flex items-center justify-center gap-1.5 tabular-nums disabled:opacity-50"
                        >
                            {isProcessingBatch ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <XCircle className="w-3.5 h-3.5" />
                            )}
                            ปัดตกที่เลือก ({selectedReports.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => onBatchResolve('APPROVE')}
                            disabled={isProcessingBatch}
                            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs transition-colors shadow-sm font-bold flex items-center justify-center gap-1.5 tabular-nums disabled:opacity-50"
                        >
                            {isProcessingBatch ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <CheckCircle className="w-3.5 h-3.5" />
                            )}
                            อนุมัติฟ้องทั้งหมด ({selectedReports.length})
                        </button>
                    </div>
                </div>
            </motion.div>
        </div>
    );
};

export default TribunalRequestsBatchInspector;
