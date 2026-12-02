import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    History,
    Loader2,
    Wrench
} from 'lucide-react';
import { format } from 'date-fns';
import { ReviewSession, User } from '../../types';

interface RevisionAlertBannerProps {
    review: ReviewSession;
    users: User[];
    isUnacknowledged: boolean;
    isAcknowledging: boolean;
    currentViewMode: string;
    onAcknowledge: () => Promise<void>;
    onGoToHistory: () => void;
}

const RevisionAlertBanner: React.FC<RevisionAlertBannerProps> = ({
    review,
    users,
    isUnacknowledged,
    isAcknowledging,
    currentViewMode,
    onAcknowledge,
    onGoToHistory
}) => {
    // Unacknowledged revisions start expanded; acknowledged ones start compact so they stay out of the way while remaining accessible
    const [isExpanded, setIsExpanded] = useState(isUnacknowledged);

    const reviewer = review.reviewerId ? users.find(u => u.id === review.reviewerId) : undefined;
    const categories = review.feedbackCategories || [];

    if (!isUnacknowledged && !isExpanded) {
        return (
            <div className="shrink-0 bg-rose-50/80 border-b border-rose-200/80 px-4 sm:px-6 py-2 flex items-center justify-between gap-2">
                <button
                    type="button"
                    onClick={() => setIsExpanded(true)}
                    className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
                >
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-rose-100 text-rose-600 shrink-0">
                        <Wrench className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0 flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-rose-700 shrink-0">
                            รับทราบการตีกลับ Draft {review.round} แล้ว
                        </span>
                        {review.feedback && (
                            <span className="text-xs text-rose-600/80 truncate max-w-[180px] sm:max-w-[360px]">
                                &ldquo;{review.feedback}&rdquo;
                            </span>
                        )}
                    </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                    {currentViewMode !== 'HISTORY' && (
                        <button
                            type="button"
                            onClick={onGoToHistory}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 cursor-pointer flex items-center gap-1"
                        >
                            <History className="w-3 h-3" />
                            <span className="hidden sm:inline">ดูประวัติ</span>
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setIsExpanded(true)}
                        aria-label="ขยายข้อความตีกลับ"
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 cursor-pointer"
                    >
                        <ChevronDown className="w-4 h-4" />
                    </button>
                </div>
            </div>
        );
    }

    return (
        <AnimatePresence initial={false}>
            <motion.div
                key={`revision-banner-${review.id}`}
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className={`shrink-0 border-b px-4 sm:px-6 py-3 ${
                    isUnacknowledged
                        ? 'bg-gradient-to-r from-red-50 via-rose-50 to-orange-50/70 border-red-200'
                        : 'bg-rose-50/70 border-rose-200/80'
                }`}
            >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    {/* Left: Alert Identity & Boss Feedback */}
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="relative shrink-0 mt-0.5">
                            <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                                    isUnacknowledged
                                        ? 'bg-red-500 text-white border-red-400 shadow-sm shadow-red-500/25'
                                        : 'bg-rose-100 text-rose-600 border-rose-200'
                                }`}
                            >
                                <AlertTriangle className="w-4 h-4" />
                            </div>
                            {isUnacknowledged && (
                                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                                    <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600 border-2 border-white" />
                                </span>
                            )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-center flex-wrap gap-1.5">
                                <span className="text-xs sm:text-sm font-bold text-red-700">
                                    งานถูกตีกลับ (Draft {review.round})
                                </span>
                                {isUnacknowledged ? (
                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-red-600 text-white">
                                        ยังไม่ได้รับทราบ
                                    </span>
                                ) : (
                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                                        <CheckCircle2 className="w-3 h-3" /> รับทราบแล้ว
                                    </span>
                                )}
                                {reviewer && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-white/80 px-2 py-0.5 rounded-md border border-red-100">
                                        {reviewer.avatarUrl && (
                                            <img
                                                src={reviewer.avatarUrl}
                                                alt={reviewer.name}
                                                className="w-3.5 h-3.5 rounded-full object-cover"
                                            />
                                        )}
                                        <span>โดย {reviewer.name}</span>
                                    </span>
                                )}
                                {review.scheduledAt && (
                                    <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                                        {format(new Date(review.scheduledAt), 'dd/MM HH:mm')}
                                    </span>
                                )}
                            </div>

                            {categories.length > 0 && (
                                <div className="flex items-center flex-wrap gap-1">
                                    {categories.map((cat) => (
                                        <span
                                            key={cat}
                                            className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white text-rose-700 border border-rose-200"
                                        >
                                            {cat}
                                        </span>
                                    ))}
                                </div>
                            )}

                            {review.feedback && (
                                <p className="text-xs sm:text-sm text-slate-800 font-medium bg-white/90 px-3 py-2 rounded-xl border border-red-100 leading-relaxed whitespace-pre-wrap break-words max-h-24 overflow-y-auto">
                                    {review.feedback}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Right: Actions */}
                    <div className="flex items-center gap-2 shrink-0 self-stretch sm:self-center">
                        {isUnacknowledged && (
                            <button
                                type="button"
                                disabled={isAcknowledging}
                                onClick={onAcknowledge}
                                className="flex-1 sm:flex-none min-h-[40px] sm:min-h-[36px] px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm cursor-pointer flex items-center justify-center gap-1.5"
                            >
                                {isAcknowledging ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                )}
                                <span>รับทราบแล้ว</span>
                            </button>
                        )}

                        {currentViewMode !== 'HISTORY' && (
                            <button
                                type="button"
                                onClick={onGoToHistory}
                                className="flex-1 sm:flex-none min-h-[40px] sm:min-h-[36px] px-3 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
                            >
                                <History className="w-3.5 h-3.5" />
                                <span>ดูประวัติ</span>
                            </button>
                        )}

                        {!isUnacknowledged && (
                            <button
                                type="button"
                                onClick={() => setIsExpanded(false)}
                                aria-label="พับข้อความตีกลับ"
                                className="min-w-[36px] min-h-[36px] rounded-xl text-rose-500 hover:bg-rose-100 cursor-pointer flex items-center justify-center"
                            >
                                <ChevronUp className="w-4 h-4" />
                            </button>
                        )}
                    </div>
                </div>
            </motion.div>
        </AnimatePresence>
    );
};

export default RevisionAlertBanner;
