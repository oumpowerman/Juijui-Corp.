import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight } from 'lucide-react';

interface DeadlineRequestsBatchBarProps {
    selectedCount: number;
    uniqueTaskCount: number;
    isProcessingBatch: boolean;
    onClearSelection: () => void;
    onOpenBatchReview: () => void;
}

/**
 * Mobile-only bottom launcher bar while multi-selecting items in the list.
 * On Desktop (lg+), the right pane switches directly into DeadlineRequestsBatchInspector
 * so there is never a second Approve/Reject bar stacked underneath.
 */
const DeadlineRequestsBatchBar: React.FC<DeadlineRequestsBatchBarProps> = ({
    selectedCount,
    uniqueTaskCount,
    isProcessingBatch,
    onClearSelection,
    onOpenBatchReview,
}) => {
    return (
        <AnimatePresence>
            {selectedCount > 0 && (
                <motion.div
                    initial={{ y: 24, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 24, opacity: 0 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] as const }}
                    className="lg:hidden shrink-0 bg-slate-800 text-white px-4 py-3 flex items-center justify-between gap-2.5 border-t border-slate-700 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
                >
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-xl bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 flex items-center justify-center text-xs font-bold tabular-nums shrink-0">
                            {selectedCount}
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">
                                เลือกอยู่ {selectedCount} รายการ
                            </p>
                            <p className="text-[11px] text-slate-300 truncate">
                                แตะเพื่อดูสรุปและอนุมัติ/ปฏิเสธพร้อมกัน
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={onClearSelection}
                            disabled={isProcessingBatch}
                            className="px-3 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs rounded-xl transition-colors font-semibold disabled:opacity-50"
                        >
                            ล้าง
                        </button>
                        <button
                            type="button"
                            onClick={onOpenBatchReview}
                            disabled={isProcessingBatch}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-500 hover:bg-indigo-600 text-white text-xs rounded-xl transition-colors font-bold tabular-nums disabled:opacity-50"
                        >
                            <span>จัดการ ({uniqueTaskCount})</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default DeadlineRequestsBatchBar;
