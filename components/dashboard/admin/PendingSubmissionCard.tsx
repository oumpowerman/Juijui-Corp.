import React, { useMemo } from 'react';
import { motion, type Variants } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import { th } from 'date-fns/locale';
import {
    ThumbsUp,
    Wrench,
    ScanEye,
    Paperclip,
    AlertTriangle,
    Sparkles
} from 'lucide-react';
import { Channel, User } from '../../../types';
import { EnrichedPendingReview } from '../../../hooks/useAdminPendingReviews';

interface PendingSubmissionCardProps {
    review: EnrichedPendingReview;
    channels: Channel[];
    users: User[];
    onInspect: (review: EnrichedPendingReview) => void;
    onQuickAction: (review: EnrichedPendingReview, action: 'PASS' | 'REVISE') => void;
    disabled?: boolean;
}

const cardVariants: Variants = {
    hidden: { opacity: 0, y: -12, scale: 0.97 },
    visible: {
        opacity: 1,
        y: 0,
        scale: 1,
        transition: {
            type: 'spring',
            stiffness: 380,
            damping: 28
        }
    },
    exit: {
        opacity: 0,
        scale: 0.95,
        y: -8,
        transition: {
            duration: 0.2,
            ease: [0.16, 1, 0.3, 1] as const
        }
    }
};

const PendingSubmissionCard = React.forwardRef<HTMLDivElement, PendingSubmissionCardProps>(
    ({ review, channels, users, onInspect, onQuickAction, disabled = false }, ref) => {
    const { task, isOverdue, isNewArrival } = review;

    const channelName = useMemo(() => {
        if (task.channelId) {
            const matched = channels.find(c => c.id === task.channelId);
            if (matched) return matched.name;
        }
        return task.type === 'CONTENT' ? 'คอนเทนต์' : 'งานทั่วไป';
    }, [channels, task.channelId, task.type]);

    const submitters = useMemo(() => {
        const ids = Array.from(
            new Set([
                ...(task.assigneeIds || []),
                ...(task.editorIds || []),
                ...(task.ideaOwnerIds || [])
            ].filter(Boolean))
        );
        return ids
            .map(id => users.find(u => u.id === id))
            .filter((u): u is User => Boolean(u));
    }, [task.assigneeIds, task.editorIds, task.ideaOwnerIds, users]);

    const assignedReviewer = useMemo(() => {
        if (!review.reviewerId) return null;
        return users.find(u => u.id === review.reviewerId) || null;
    }, [review.reviewerId, users]);

    const submittedRelativeTime = useMemo(() => {
        const refDate = review.createdAt || review.scheduledAt;
        try {
            return formatDistanceToNow(refDate, { addSuffix: true, locale: th });
        } catch {
            return 'เมื่อสักครู่';
        }
    }, [review.createdAt, review.scheduledAt]);

    const attachmentCount = useMemo(() => {
        const assetUrls = new Set<string>();
        if (review.submissionAssetUrl?.trim()) {
            assetUrls.add(review.submissionAssetUrl.trim());
        }
        (task.assets || []).forEach(asset => {
            if (asset.url?.trim()) assetUrls.add(asset.url.trim());
        });
        return assetUrls.size;
    }, [review.submissionAssetUrl, task.assets]);

    const primarySubmitter = submitters[0];
    const extraSubmittersCount = Math.max(0, submitters.length - 1);

    return (
        <motion.div
            ref={ref}
            layout="position"
            variants={cardVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={() => !disabled && onInspect(review)}
            role="button"
            tabIndex={0}
            onKeyDown={e => {
                if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
                    e.preventDefault();
                    onInspect(review);
                }
            }}
            aria-label={`ตรวจงาน ${task.title}`}
            className={`group relative flex flex-col justify-between rounded-2xl p-4 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                isNewArrival
                    ? 'bg-amber-50/95 border border-amber-400 ring-2 ring-amber-300/70 shadow-md shadow-amber-200/40'
                    : isOverdue
                        ? 'bg-white/95 border border-rose-200/90 hover:border-rose-300 shadow-sm'
                        : 'bg-white/90 border border-amber-200/70 hover:border-amber-300 shadow-sm'
            }`}
        >
            {/* Top section: Zero-Pill clean metadata + Title */}
            <div className="min-w-0 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                        {isNewArrival && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold shrink-0">
                                <Sparkles className="w-2.5 h-2.5" />
                                ใหม่
                            </span>
                        )}
                        {!isNewArrival && isOverdue && (
                            <span className="inline-flex items-center gap-1 text-rose-600 font-bold shrink-0">
                                <AlertTriangle className="w-3 h-3" />
                                เกินกำหนด
                            </span>
                        )}
                        <span className="truncate text-slate-600 font-semibold">{channelName}</span>
                        <span className="text-slate-300 shrink-0">·</span>
                        <span className="tabular-nums shrink-0">รอบที่ {review.round}</span>
                    </div>

                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {submittedRelativeTime}
                    </span>
                </div>

                <h4 className="text-sm font-bold text-slate-900 line-clamp-1 group-hover:text-amber-800 transition-colors">
                    {task.title}
                </h4>

                {/* Submitter & Reviewer line */}
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                        {primarySubmitter ? (
                            <>
                                <img
                                    src={primarySubmitter.avatarUrl}
                                    alt={primarySubmitter.name}
                                    className="w-5 h-5 rounded-full object-cover border border-white shadow-xs shrink-0"
                                />
                                <span className="truncate font-medium text-slate-700">
                                    {primarySubmitter.name}
                                    {extraSubmittersCount > 0 ? ` +${extraSubmittersCount}` : ''}
                                </span>
                            </>
                        ) : (
                            <span className="truncate text-slate-400">สมาชิกในทีม</span>
                        )}
                        {assignedReviewer && (
                            <>
                                <span className="text-slate-300 shrink-0">·</span>
                                <span className="truncate text-[11px] text-slate-500">
                                    ถึง {assignedReviewer.name}
                                </span>
                            </>
                        )}
                    </div>

                    {attachmentCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 shrink-0 tabular-nums">
                            <Paperclip className="w-3 h-3" />
                            {attachmentCount}
                        </span>
                    )}
                </div>

                {/* Optional 1-line Submission Note */}
                {review.submissionNotes && (
                    <p className="text-xs text-slate-500 line-clamp-1 bg-slate-50/90 border border-slate-100 rounded-lg px-2.5 py-1.5">
                        &ldquo;{review.submissionNotes}&rdquo;
                    </p>
                )}
            </div>

            {/* Bottom Compact Action Row */}
            <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center gap-2">
                <button
                    type="button"
                    disabled={disabled}
                    onClick={e => {
                        e.stopPropagation();
                        onInspect(review);
                    }}
                    className="flex-1 min-h-[40px] sm:min-h-[36px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                    <ScanEye className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">ตรวจงาน</span>
                </button>

                <button
                    type="button"
                    disabled={disabled}
                    onClick={e => {
                        e.stopPropagation();
                        onQuickAction(review, 'PASS');
                    }}
                    title="อนุมัติผ่านทันที"
                    aria-label={`อนุมัติผ่านงาน ${task.title}`}
                    className="min-w-[44px] sm:min-w-[38px] min-h-[40px] sm:min-h-[36px] px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200/80 hover:border-emerald-600 text-xs font-bold flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
                >
                    <ThumbsUp className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">ผ่าน</span>
                </button>

                <button
                    type="button"
                    disabled={disabled}
                    onClick={e => {
                        e.stopPropagation();
                        onQuickAction(review, 'REVISE');
                    }}
                    title="ส่งกลับแก้ไข"
                    aria-label={`สั่งแก้ไขงาน ${task.title}`}
                    className="min-w-[44px] sm:min-w-[38px] min-h-[40px] sm:min-h-[36px] px-2.5 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200/80 hover:border-rose-600 text-xs font-bold flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
                >
                    <Wrench className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">แก้</span>
                </button>
            </div>
        </motion.div>
    );
});

PendingSubmissionCard.displayName = 'PendingSubmissionCard';

export default PendingSubmissionCard;
