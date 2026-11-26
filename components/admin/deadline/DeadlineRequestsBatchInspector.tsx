import React, { useMemo } from 'react';
import { DeadlineRequest, Task, User } from '../../../types';
import { motion } from 'framer-motion';
import {
    Layers,
    Calendar,
    ArrowLeft,
    CheckCircle,
    XCircle,
    Info,
    Loader2,
    X
} from 'lucide-react';
import { formatDisplayDate } from '../../ui/DatePickerModal';
import { getCalendarDayDiff } from '../../../utils/dateUtils';

interface DeadlineRequestsBatchInspectorProps {
    selectedRequests: DeadlineRequest[];
    tasks: Task[];
    currentUser?: User;
    otherAdminCount: number;
    rejectionReason: string;
    setRejectionReason: (val: string) => void;
    rejectionTemplates: string[];
    isProcessingBatch: boolean;
    onRemoveItem: (id: string) => void;
    onClearSelection: () => void;
    onBackMobile?: () => void;
    onBatchResolve: (isApproved: boolean) => void;
}

const DeadlineRequestsBatchInspector: React.FC<DeadlineRequestsBatchInspectorProps> = ({
    selectedRequests,
    tasks,
    currentUser,
    otherAdminCount,
    rejectionReason,
    setRejectionReason,
    rejectionTemplates,
    isProcessingBatch,
    onRemoveItem,
    onClearSelection,
    onBackMobile,
    onBatchResolve,
}) => {
    const uniqueTaskCount = useMemo(() => {
        const keys = new Set(
            selectedRequests.map((r) => `${r.requestType || 'TASK'}:${r.taskId}`)
        );
        return keys.size;
    }, [selectedRequests]);

    return (
        <div className="bg-slate-50/60 flex flex-col min-h-0 h-full text-left">
            <motion.div
                key="batch-inspector"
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
                            กลับไปเลือกคำขอเพิ่ม
                        </button>
                        <span className="text-[11px] text-slate-400 font-medium">จัดการแบบกลุ่ม</span>
                    </div>
                )}

                {/* Scrollable Body */}
                <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                    {/* Batch Mode Header Summary */}
                    <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200/80">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-200/80 flex items-center justify-center text-indigo-600 shrink-0">
                                <Layers className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h3 className="text-sm text-slate-800 font-bold">
                                        สรุปการจัดการแบบกลุ่ม
                                    </h3>
                                    <span className="px-2 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-bold tabular-nums">
                                        {selectedRequests.length} รายการ
                                        {uniqueTaskCount !== selectedRequests.length ? ` (${uniqueTaskCount} งาน)` : ''}
                                    </span>
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    หากกดอนุมัติแบบกลุ่ม ระบบจะปรับกำหนดส่งตามวันที่พนักงานขอไว้ของแต่ละงาน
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

                    {/* Other Admin Notice */}
                    {otherAdminCount > 0 && (
                        <div className="px-3.5 py-2.5 bg-indigo-50/70 border border-indigo-200/80 rounded-2xl flex items-center gap-2.5 text-xs text-indigo-900">
                            <Info className="w-4 h-4 text-indigo-600 shrink-0" />
                            <span>
                                มี <strong>{otherAdminCount} รายการ</strong> ที่ระบุส่งถึง Admin ท่านอื่น · คุณสามารถพิจารณาอนุมัติหรือปฏิเสธแทนได้
                            </span>
                        </div>
                    )}

                    {/* Selected Requests List */}
                    <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-700">
                                รายการคำขอที่เลือกไว้
                            </span>
                            <span className="text-[11px] text-slate-400 font-medium tabular-nums">
                                {selectedRequests.length} ใบ
                            </span>
                        </div>

                        <div className="divide-y divide-slate-100 max-h-[260px] overflow-y-auto overscroll-contain">
                            {selectedRequests.map((req) => {
                                const origTask = tasks.find((t) => t.id === req.taskId);
                                const origDate = req.originalDeadline || origTask?.endDate;
                                const diffDays = origDate ? getCalendarDayDiff(origDate, req.newDeadline) : 0;
                                const isOtherAdmin = Boolean(req.approverId && req.approverId !== currentUser?.id);

                                return (
                                    <div
                                        key={req.id}
                                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors"
                                    >
                                        <div className="flex items-center gap-3 min-w-0 flex-1">
                                            {req.user?.avatarUrl ? (
                                                <img
                                                    src={req.user.avatarUrl}
                                                    alt={req.user.name || 'ผู้ขอ'}
                                                    referrerPolicy="no-referrer"
                                                    className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                                                />
                                            ) : (
                                                <div className="w-8 h-8 rounded-full bg-indigo-50 border border-indigo-200/70 flex items-center justify-center text-indigo-700 text-xs font-bold shrink-0">
                                                    {req.user?.name?.charAt(0) || '?'}
                                                </div>
                                            )}

                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <p className="text-xs font-bold text-slate-800 truncate">
                                                        {req.taskTitle || 'ไม่พบชื่องาน'}
                                                    </p>
                                                    {isOtherAdmin && (
                                                        <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 font-medium shrink-0">
                                                            ถึง {req.approver?.name || 'Admin อื่น'}
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                                    <span className="font-medium text-slate-600 truncate max-w-[130px]">
                                                        {req.user?.name || 'พนักงาน'}
                                                    </span>
                                                    <span aria-hidden="true">·</span>
                                                    <span className="inline-flex items-center gap-1">
                                                        <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                                                        {origDate ? formatDisplayDate(origDate) : '-'} →{' '}
                                                        <strong className="text-indigo-700 font-bold">
                                                            {formatDisplayDate(req.newDeadline)}
                                                        </strong>
                                                    </span>
                                                    {diffDays > 0 && (
                                                        <span className="text-amber-700 font-semibold">
                                                            (+{diffDays} วัน)
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => onRemoveItem(req.id)}
                                            disabled={isProcessingBatch}
                                            aria-label={`นำคำขอ ${req.taskTitle || ''} ออกจากกลุ่ม`}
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

                    {/* Shared Rejection Reason Panel */}
                    <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-2.5">
                        <label className="block text-xs font-bold text-slate-700">
                            เหตุผลประกอบการปฏิเสธแบบกลุ่ม (ส่งแจ้งเตือนให้พนักงานทุกใบที่เลือกหากกดปฏิเสธ)
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                            {rejectionTemplates.map((tpl, idx) => {
                                const isActive = rejectionReason === tpl;
                                return (
                                    <button
                                        key={idx}
                                        type="button"
                                        disabled={isProcessingBatch}
                                        onClick={() => setRejectionReason(isActive ? '' : tpl)}
                                        className={`px-2.5 py-1 border text-[11px] rounded-xl text-left transition-colors ${
                                            isActive
                                                ? 'bg-rose-50 border-rose-300 text-rose-800 font-semibold'
                                                : 'bg-slate-50 hover:bg-rose-50/50 border-slate-200 text-slate-600 hover:text-rose-700'
                                        }`}
                                    >
                                        {tpl}
                                    </button>
                                );
                            })}
                        </div>
                        <textarea
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            disabled={isProcessingBatch}
                            placeholder="เลือกข้อความด้านบน หรือพิมพ์เหตุผลเพิ่มเติมกรณีปฏิเสธทั้งกลุ่ม (หากเว้นว่างจะใช้ข้อความมาตรฐาน)..."
                            className="w-full px-3 py-2 bg-slate-50/70 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-300 resize-none h-16"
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
                            onClick={() => onBatchResolve(false)}
                            disabled={isProcessingBatch}
                            className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-xl text-xs transition-colors font-bold flex items-center justify-center gap-1.5 tabular-nums disabled:opacity-50"
                        >
                            {isProcessingBatch ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <XCircle className="w-3.5 h-3.5" />
                            )}
                            ปฏิเสธที่เลือก ({uniqueTaskCount})
                        </button>
                        <button
                            type="button"
                            onClick={() => onBatchResolve(true)}
                            disabled={isProcessingBatch}
                            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs transition-colors shadow-sm font-bold flex items-center justify-center gap-1.5 tabular-nums disabled:opacity-50"
                        >
                            {isProcessingBatch ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <CheckCircle className="w-3.5 h-3.5" />
                            )}
                            อนุมัติที่เลือกทั้งหมด ({uniqueTaskCount})
                        </button>
                    </div>
                </div>
            </motion.div>
        </div>
    );
};

export default DeadlineRequestsBatchInspector;
