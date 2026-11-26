import React, { useState, useEffect } from 'react';
import { Trash2, X, AlertTriangle, BellRing, Calendar, Sparkles } from 'lucide-react';
import { format, isValid } from 'date-fns';
import { th } from 'date-fns/locale';
import BaseModal from '../common/BaseModal';

export interface DeleteTaskReasonPrompt {
    taskTitle: string;
    taskType?: 'CONTENT' | 'TASK';
    endDate?: Date | string | null;
}

interface DeleteTaskReasonModalProps {
    isOpen: boolean;
    prompt: DeleteTaskReasonPrompt | null;
    onConfirm: (reason: string) => void;
    onCancel: () => void;
}

const QUICK_REASONS = [
    'สร้างงานซ้ำ',
    'ยกเลิกแผนงานนี้',
    'เปลี่ยนรายละเอียดและสร้างใหม่',
    'สร้างผิดหมวดหมู่ / ผิดช่องทาง',
    'รวมเข้ากับงานอื่นแล้ว',
];

const MIN_REASON_LENGTH = 3;

export const DeleteTaskReasonModal: React.FC<DeleteTaskReasonModalProps> = ({
    isOpen,
    prompt,
    onConfirm,
    onCancel,
}) => {
    const [reason, setReason] = useState('');

    useEffect(() => {
        if (isOpen) {
            setReason('');
        }
    }, [isOpen, prompt?.taskTitle]);

    const trimmedReason = reason.trim();
    const isValidReason = trimmedReason.length >= MIN_REASON_LENGTH;
    const isContent = prompt?.taskType === 'CONTENT';

    const formattedDeadline = (() => {
        if (!prompt?.endDate) return null;
        const d = prompt.endDate instanceof Date ? prompt.endDate : new Date(prompt.endDate);
        if (!isValid(d)) return null;
        return format(d, 'd MMM yyyy', { locale: th });
    })();

    const handleSubmit = (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!isValidReason) return;
        onConfirm(trimmedReason);
    };

    const handleQuickReasonClick = (chip: string) => {
        if (!reason.trim()) {
            setReason(chip);
        } else if (!reason.includes(chip)) {
            setReason(`${reason.trim()} (${chip})`);
        }
    };

    return (
        <BaseModal
            isOpen={isOpen}
            onClose={onCancel}
            zIndex={100050}
            containerClassName="p-0 sm:p-4 md:p-6"
            backdropClassName="bg-slate-900/45 backdrop-blur-sm"
            windowClassName="bg-white w-full max-w-lg rounded-t-[2rem] sm:rounded-3xl shadow-2xl border border-rose-100 overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[85vh]"
        >
            {/* 1. Rigid Header */}
            <div className="flex-shrink-0 px-5 sm:px-6 py-4 bg-gradient-to-r from-rose-50/90 via-pink-50/60 to-amber-50/40 border-b border-rose-100/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 border border-rose-200/80 flex items-center justify-center shrink-0 shadow-sm">
                        <Trash2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base sm:text-lg font-bold text-slate-800 leading-tight">
                                ยืนยันการลบงาน
                            </h3>
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border ${
                                isContent
                                    ? 'bg-purple-50 text-purple-600 border-purple-200/70'
                                    : 'bg-sky-50 text-sky-600 border-sky-200/70'
                            }`}>
                                {isContent ? 'คอนเทนต์' : 'งานทั่วไป'}
                            </span>
                        </div>
                        <p className="text-xs font-medium text-slate-500 mt-0.5">
                            กรุณาระบุเหตุผลก่อนลบงานออกจากระบบ
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={onCancel}
                    aria-label="ปิดหน้าต่าง"
                    className="p-2 -mr-1 text-slate-400 hover:text-slate-600 hover:bg-white/80 rounded-xl min-w-[40px] min-h-[40px] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                >
                    <X className="w-5 h-5" />
                </button>
            </div>

            {/* 2. Scrollable Body */}
            <form
                id="delete-task-reason-form"
                onSubmit={handleSubmit}
                className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-4"
            >
                {/* Task Preview Card */}
                <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/70 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                                รายการที่จะลบ
                            </span>
                            <p className="text-sm font-bold text-slate-800 break-words mt-0.5">
                                {prompt?.taskTitle || 'ไม่ระบุชื่องาน'}
                            </p>
                        </div>
                    </div>
                    {formattedDeadline && (
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 bg-white px-2.5 py-1 rounded-xl border border-slate-200/70">
                            <Calendar className="w-3.5 h-3.5 text-rose-400" />
                            <span>กำหนดส่งเดิม: {formattedDeadline}</span>
                        </div>
                    )}
                </div>

                {/* Admin Alert Notice */}
                <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/70 text-amber-800">
                    <div className="w-7 h-7 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0 mt-0.5">
                        <BellRing className="w-4 h-4" />
                    </div>
                    <div className="text-xs leading-relaxed">
                        <p className="font-bold text-amber-900">
                            ระบบจะส่งแจ้งเตือนไปยังหัวหน้า (Admin) ทันที
                        </p>
                        <p className="font-medium text-amber-700/90 mt-0.5">
                            ชื่องานและเหตุผลที่คุณระบุจะถูกส่งผ่านทั้ง LINE ส่วนตัวและการแจ้งเตือนในแอป และการลบนี้ไม่สามารถย้อนกลับได้
                            {isContent ? ' (รวมถึงงานย่อยที่ผูกกับคอนเทนต์นี้)' : ''}
                        </p>
                    </div>
                </div>

                {/* Quick Reason Chips */}
                <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-rose-400" />
                        เลือกเหตุผลด่วน (แตะเพื่อเติมข้อความ)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                        {QUICK_REASONS.map((chip) => {
                            const isSelected = reason.trim() === chip;
                            return (
                                <button
                                    key={chip}
                                    type="button"
                                    onClick={() => handleQuickReasonClick(chip)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                                        isSelected
                                            ? 'bg-rose-100 text-rose-700 border-rose-300 shadow-sm'
                                            : 'bg-rose-50/50 text-slate-600 border-rose-100 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
                                    }`}
                                >
                                    {chip}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Mandatory Reason Input */}
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <label
                            htmlFor="delete-task-reason-input"
                            className="text-xs font-bold text-slate-700 flex items-center gap-1"
                        >
                            เหตุผลในการลบงาน
                            <span className="text-rose-500">*</span>
                        </label>
                        <span className={`text-[11px] font-semibold ${
                            isValidReason ? 'text-emerald-600' : 'text-slate-400'
                        }`}>
                            {trimmedReason.length} ตัวอักษร
                        </span>
                    </div>
                    <textarea
                        id="delete-task-reason-input"
                        rows={3}
                        autoFocus
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        onKeyDown={(e) => {
                            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && isValidReason) {
                                handleSubmit();
                            }
                        }}
                        placeholder="เช่น สร้างงานซ้ำกับอีกใบ, ลูกค้ายกเลิกแผนงานนี้แล้ว..."
                        className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-slate-200/80 bg-white text-sm font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:border-rose-300 focus:ring-4 focus:ring-rose-100/70 transition-all resize-none"
                    />
                    {!isValidReason && (
                        <p className="text-[11px] font-medium text-rose-500 flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            กรุณาระบุเหตุผลอย่างน้อย {MIN_REASON_LENGTH} ตัวอักษรเพื่อเปิดปุ่มยืนยันการลบ
                        </p>
                    )}
                </div>
            </form>

            {/* 3. Rigid Sticky Footer */}
            <div className="flex-shrink-0 px-5 sm:px-6 py-3.5 bg-slate-50/90 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                <button
                    type="button"
                    onClick={onCancel}
                    className="w-full sm:w-auto px-4 py-2.5 text-sm font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                    ยกเลิก
                </button>
                <button
                    type="submit"
                    form="delete-task-reason-form"
                    disabled={!isValidReason}
                    className={`w-full sm:w-auto px-5 py-2.5 text-sm font-bold rounded-xl flex items-center justify-center gap-2 transition-all ${
                        isValidReason
                            ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-md shadow-rose-200 active:scale-[0.98] cursor-pointer'
                            : 'bg-rose-200/70 text-white/90 cursor-not-allowed'
                    }`}
                >
                    <Trash2 className="w-4 h-4" />
                    <span>ยืนยันลบงานและแจ้งหัวหน้า</span>
                </button>
            </div>
        </BaseModal>
    );
};

export default DeleteTaskReasonModal;
