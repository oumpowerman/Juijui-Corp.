import React, { useState, useEffect } from 'react';
import { TribunalReport, User } from '../../../types';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Scale, AlertCircle, FileText, MessageSquare, Check, X,
    ExternalLink, Loader2, ArrowLeft
} from 'lucide-react';
import { useGameConfig } from '../../../context/GameConfigContext';

interface TribunalRequestsInspectorProps {
    selectedReport: TribunalReport | null;
    allUsers: User[];
    onResolve: (reportId: string, decision: 'APPROVE' | 'REJECT', feedback: string) => Promise<void>;
    isProcessing: boolean;
    setSelectedReport: (report: TribunalReport | null) => void;
    feedbackTemplates: { label: string; text: string }[];
}

const TribunalRequestsInspector: React.FC<TribunalRequestsInspectorProps> = ({
    selectedReport,
    allUsers,
    onResolve,
    isProcessing,
    setSelectedReport,
    feedbackTemplates
}) => {
    const { config } = useGameConfig();
    const [feedback, setFeedback] = useState('');
    const [isApplying, setIsApplying] = useState<'APPROVE' | 'REJECT' | null>(null);

    // Reset feedback on report switch
    useEffect(() => {
        setFeedback('');
        setIsApplying(null);
    }, [selectedReport?.id]);

    const tCfg = config?.TRIBUNAL_CONFIG || {
        reward_hp: 10,
        reward_points: 50,
        penalty_hp: 20,
        false_report_penalty_hp: 15
    };

    const getCategoryDetails = (catId: string) => {
        const list: Record<string, { label: string; text: string; severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'; color: string }> = {
            toilet: { label: '🚽 สุขา', text: 'สุขาออฟฟิศไม่สะอาด ลืมเช็ดถู หรือทำสกปรก', severity: 'LOW', color: 'bg-slate-100 text-slate-700 border-slate-200' },
            kitchen: { label: '🍽️ ของกิน/ครัว', text: 'ครัวเลอะเทอะ ลืมล้างชาม หรือกินหกไม่ช่วยเช็ด', severity: 'MEDIUM', color: 'bg-amber-100 text-amber-700 border-amber-200' },
            behavior: { label: '🗣️ พฤติกรรม', text: 'ใช้วาจาในที่สาธารณะไม่เหมาะ ลืมลงทะเบียนบันทึกเวลา หรือป่วนทีม', severity: 'HIGH', color: 'bg-orange-100 text-orange-700 border-orange-200' },
            property: { label: '🔨 ของพัง', text: 'สร้างความเสียหายต่อเครื่องใช้ เฟอร์นิเจอร์ หรืออุปกรณ์ไฟฟ้า', severity: 'CRITICAL', color: 'bg-rose-100 text-rose-700 border-rose-200' },
            other: { label: '📝 อื่นๆ', text: 'อื่นๆ นอกเหนือการจัดหมวดหมู่ระบบศาล', severity: 'LOW', color: 'bg-slate-100 text-slate-600 border-slate-200' }
        };
        return list[catId] || { label: catId, text: '', severity: 'LOW', color: 'bg-indigo-100 text-indigo-700 border-indigo-200' };
    };

    const handleActionClick = async (decision: 'APPROVE' | 'REJECT') => {
        if (!selectedReport) return;
        setIsApplying(decision);
        await onResolve(
            selectedReport.id,
            decision,
            feedback.trim() || 'ดำเนินการตัดสินโดยผู้ดูแลระบบศาลวินัย'
        );
        setIsApplying(null);
    };

    const reporter = selectedReport ? allUsers.find((u) => u.id === selectedReport.reporter_id) : null;
    const target = selectedReport?.target_id ? allUsers.find((u) => u.id === selectedReport.target_id) : null;
    const reporterName = selectedReport
        ? selectedReport.is_anonymous
            ? 'สมาชิกไม่ประสงค์ออกนาม (Anonymous)'
            : (reporter?.name || 'ไม่ระบุชื่อ')
        : '';
    const targetName = target?.name || 'ผู้ร่วมงาน / ไม่ระบุชื่อ';
    const cat = selectedReport ? getCategoryDetails(selectedReport.category) : null;
    const isPending = selectedReport?.status === 'PENDING';

    return (
        <div className="bg-slate-50/60 flex flex-col min-h-0 h-full text-left">
            <AnimatePresence mode="wait">
                {!selectedReport || !cat ? (
                    <motion.div
                        key="empty-tribunal-inspector"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.16 }}
                        className="flex-1 flex flex-col items-center justify-center text-center p-8"
                    >
                        <div className="w-14 h-14 bg-indigo-50 border border-indigo-200/70 text-indigo-600 rounded-2xl flex items-center justify-center mb-3">
                            <Scale className="w-6 h-6" />
                        </div>
                        <h3 className="text-sm text-slate-800 font-bold">เลือกรายการคดีจากด้านซ้ายเพื่อพิจารณา</h3>
                        <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">
                            คลิกที่การ์ดคดีเพื่อเปิดแฟ้มตรวจหลักฐานรายใบ หรือติ๊กถูกหน้าคดีรอตัดสินเพื่อจัดการหลายคดีพร้อมกัน
                        </p>
                    </motion.div>
                ) : (
                    <motion.div
                        key={selectedReport.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.15 }}
                        className="flex-1 flex flex-col min-h-0 h-full"
                    >
                        {/* Mobile Back Bar */}
                        <div className="lg:hidden px-4 py-2.5 bg-white border-b border-slate-200/80 flex items-center justify-between shrink-0">
                            <button
                                type="button"
                                onClick={() => setSelectedReport(null)}
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800 py-1"
                            >
                                <ArrowLeft className="w-4 h-4" />
                                กลับไปหน้ารายการคดี
                            </button>
                            <span className="text-[11px] text-slate-400 font-medium">รายละเอียดคดี</span>
                        </div>

                        {/* Case Header */}
                        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200/80 bg-white flex items-center justify-between gap-3 shrink-0">
                            <div className="text-left min-w-0">
                                <span className="text-[10px] uppercase tracking-wider text-indigo-500 font-bold block tabular-nums">
                                    CASE NO: {selectedReport.id.substring(0, 8).toUpperCase()}
                                </span>
                                <h3 className="text-xs sm:text-sm text-slate-800 font-bold flex items-center gap-1.5 truncate">
                                    <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <span className="truncate">แฟ้มพิจารณาสำนวนวินัย</span>
                                </h3>
                            </div>
                            <span
                                className={`text-[11px] px-2.5 py-0.5 rounded-lg border shrink-0 font-bold ${
                                    selectedReport.status === 'PENDING'
                                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                                        : selectedReport.status === 'APPROVED'
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                            : 'bg-rose-50 text-rose-700 border-rose-200'
                                }`}
                            >
                                {selectedReport.status === 'PENDING'
                                    ? 'กำลังสืบพยาน'
                                    : selectedReport.status === 'APPROVED'
                                        ? 'ลงทัณฑ์เรียบร้อย'
                                        : 'ปัดตกแล้ว'}
                            </span>
                        </div>

                        {/* Scrollable Inspector Body */}
                        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                            {/* Visual relationship panel: reporter -> target */}
                            <div className="bg-white border border-slate-200/80 text-left p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4 justify-between">
                                <div className="flex items-center gap-2.5 text-left min-w-0 w-full sm:w-auto">
                                    {selectedReport.is_anonymous ? (
                                        <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-lg shrink-0">
                                            🕵️
                                        </div>
                                    ) : reporter?.avatarUrl ? (
                                        <img
                                            src={reporter.avatarUrl}
                                            alt={reporterName}
                                            className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                                            referrerPolicy="no-referrer"
                                        />
                                    ) : (
                                        <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 text-xs font-bold shrink-0">
                                            {reporterName.charAt(0)}
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                                            ผู้เปิดแฟ้มฟ้อง
                                        </span>
                                        <h4 className="text-xs text-slate-800 font-bold truncate">{reporterName}</h4>
                                        <p className="text-[11px] text-slate-400 truncate">
                                            {selectedReport.is_anonymous ? 'ส่งแบบไม่ระบุตัวตน' : (reporter?.position || 'ทีมงาน')}
                                        </p>
                                    </div>
                                </div>

                                <div className="text-slate-300 font-bold text-sm hidden sm:block shrink-0">➔</div>

                                <div className="flex items-center gap-2.5 p-2.5 bg-rose-50/60 border border-rose-200/70 rounded-2xl text-left w-full sm:w-auto min-w-0">
                                    {target?.avatarUrl ? (
                                        <img
                                            src={target.avatarUrl}
                                            alt={targetName}
                                            className="w-10 h-10 rounded-full object-cover border border-rose-200 shrink-0"
                                            referrerPolicy="no-referrer"
                                        />
                                    ) : (
                                        <div className="w-10 h-10 rounded-full bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600 text-xs font-bold shrink-0">
                                            {targetName.charAt(0)}
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <span className="text-[10px] uppercase font-bold text-rose-500 tracking-wider block">
                                            ผู้ถูกยื่นเรื่อง
                                        </span>
                                        <h4 className="text-xs text-rose-950 font-bold truncate">{targetName}</h4>
                                        <p className="text-[11px] text-rose-600/80 tabular-nums">
                                            Lv.{target?.level || 1} · HP {target?.hp ?? 100}/{target?.maxHp || 100}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Category & description */}
                            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-2.5 text-left">
                                <div className="flex flex-wrap justify-between items-center gap-2">
                                    <span className={`font-bold px-2.5 py-0.5 rounded-lg border text-[11px] ${cat.color}`}>
                                        {cat.label}
                                    </span>
                                    <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">
                                        ระดับวินัย: {cat.severity}
                                    </span>
                                </div>
                                <p className="text-xs sm:text-sm text-slate-700 italic bg-slate-50/70 p-3 border border-slate-100 rounded-xl leading-relaxed">
                                    "{selectedReport.description}"
                                </p>
                                {cat.text && (
                                    <span className="text-[11px] text-slate-400 block">{cat.text}</span>
                                )}
                            </div>

                            {/* Linked evidence block */}
                            {selectedReport.evidence_url && (
                                <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-2 text-left">
                                    <h4 className="text-xs text-slate-800 font-bold flex items-center gap-1.5">
                                        📂 หลักฐานประกอบคำร้อง
                                    </h4>
                                    <a
                                        href={selectedReport.evidence_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center justify-between gap-2 p-2.5 bg-indigo-50/50 text-indigo-600 rounded-xl text-xs font-bold hover:bg-indigo-100/50 transition-colors border border-indigo-100 min-w-0"
                                    >
                                        <span className="truncate">เปิดดูไฟล์หลักฐาน: {selectedReport.evidence_url}</span>
                                        <ExternalLink className="w-3.5 h-3.5 shrink-0 text-indigo-500" />
                                    </a>
                                </div>
                            )}

                            {/* Gamification Mechanics */}
                            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3 text-left">
                                <h4 className="text-xs text-slate-800 flex items-center gap-1.5 font-bold">
                                    <AlertCircle className="w-4 h-4 text-indigo-500 shrink-0" />
                                    เกณฑ์การปรับค่าพลังของคำตัดสิน
                                </h4>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-left tabular-nums">
                                    <div className="p-3 bg-emerald-50/40 border border-emerald-200/70 rounded-xl space-y-1">
                                        <span className="text-[11px] font-bold text-emerald-700 block">
                                            หากอนุมัติฟ้อง (Approve)
                                        </span>
                                        <div className="text-[11px] text-slate-600 space-y-0.5">
                                            <p>• ผู้ฟ้อง: <strong className="text-emerald-700">+{tCfg.reward_hp} HP, +{tCfg.reward_points} JP</strong></p>
                                            <p>• ผู้ถูกฟ้อง: <strong className="text-rose-700">-{tCfg.penalty_hp} HP</strong></p>
                                        </div>
                                    </div>

                                    <div className="p-3 bg-rose-50/40 border border-rose-200/70 rounded-xl space-y-1">
                                        <span className="text-[11px] font-bold text-rose-700 block">
                                            หากปัดตก / ฟ้องเท็จ (Reject)
                                        </span>
                                        <div className="text-[11px] text-slate-600 space-y-0.5">
                                            <p>• ผู้ส่งเรื่อง: <strong className="text-rose-700">-{tCfg.false_report_penalty_hp} HP (ฟ้องเท็จ)</strong></p>
                                            <p>• ผู้ถูกฟ้อง: <strong className="text-slate-500">ไม่มีผลกระทบ</strong></p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Verdict Feedback Panel */}
                            {isPending ? (
                                <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-2.5 text-left">
                                    <label className="flex items-center gap-1.5 text-xs text-slate-700 font-bold">
                                        <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                                        เหตุผลประกอบคำตัดสิน (Admin Verdict Feedback)
                                    </label>
                                    <div className="flex flex-wrap gap-1.5">
                                        {feedbackTemplates.map((tpl, idx) => {
                                            const isActive = feedback === tpl.text;
                                            return (
                                                <button
                                                    key={idx}
                                                    type="button"
                                                    disabled={isProcessing || isApplying !== null}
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
                                        disabled={isProcessing || isApplying !== null}
                                        placeholder="เลือกข้อความด้านบน หรือพิมพ์เหตุผลประกอบคำตัดสิน..."
                                        className="w-full p-3 bg-slate-50/70 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-300 min-h-[84px] resize-none"
                                    />
                                </div>
                            ) : (
                                <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-1.5 text-left">
                                    <h4 className="text-xs text-slate-700 font-bold flex items-center gap-1.5">
                                        <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                                        บันทึกคำตัดสินของศาล
                                    </h4>
                                    <p className="text-xs text-slate-600 bg-slate-50/70 border border-slate-100 rounded-xl p-3">
                                        {selectedReport.admin_feedback || 'ไม่ได้ระบุหมายเหตุเพิ่มเติม'}
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* Sticky Responsive Decision Footer */}
                        <div className="px-4 sm:px-6 py-3.5 bg-white border-t border-slate-200/80 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 shrink-0 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                            <button
                                type="button"
                                onClick={() => setSelectedReport(null)}
                                disabled={isProcessing || isApplying !== null}
                                className="hidden lg:inline-flex px-3.5 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs text-slate-600 hover:text-slate-900 transition-colors font-semibold disabled:opacity-50"
                            >
                                ปิดรายละเอียด
                            </button>

                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto sm:justify-end">
                                <button
                                    type="button"
                                    onClick={() => handleActionClick('REJECT')}
                                    disabled={isProcessing || isApplying !== null || !isPending}
                                    className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-xl text-xs transition-colors font-bold tabular-nums disabled:opacity-40"
                                >
                                    {isApplying === 'REJECT' ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                        <X className="w-3.5 h-3.5" />
                                    )}
                                    ปัดตก / ฟ้องเท็จ (-{tCfg.false_report_penalty_hp} HP)
                                </button>

                                <button
                                    type="button"
                                    onClick={() => handleActionClick('APPROVE')}
                                    disabled={isProcessing || isApplying !== null || !isPending}
                                    className="flex items-center justify-center gap-1.5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs transition-colors font-bold shadow-sm tabular-nums disabled:opacity-40"
                                >
                                    {isApplying === 'APPROVE' ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                        <Check className="w-3.5 h-3.5" />
                                    )}
                                    อนุมัติฟ้อง (-{tCfg.penalty_hp} HP)
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default TribunalRequestsInspector;

