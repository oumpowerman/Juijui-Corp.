import React from 'react';
import {
    CheckCircle2,
    Wrench,
    Clock,
    Star,
    UserCheck,
    AlertTriangle,
    MessageSquare
} from 'lucide-react';
import { ReviewSession, User } from '../../types';

interface QuickReviewStatusBannerProps {
    review: ReviewSession;
    users: User[];
    currentUser: User;
}

const QuickReviewStatusBanner: React.FC<QuickReviewStatusBannerProps> = ({
    review,
    users,
    currentUser
}) => {
    const reviewer = review.reviewerId ? users.find(u => u.id === review.reviewerId) : null;
    const isAssignedToMe = Boolean(review.reviewerId && review.reviewerId === currentUser.id);
    const isAssignedToOther = Boolean(review.reviewerId && review.reviewerId !== currentUser.id);

    // 1. ALREADY REVIEWED SUMMARY CARD (PASSED / REVISE / EXPIRED)
    if (review.status !== 'PENDING') {
        const isPassed = review.status === 'PASSED';
        const isRevise = review.status === 'REVISE';

        const bannerTheme = isPassed
            ? {
                  wrapper: 'bg-emerald-50/90 border-emerald-200/80',
                  iconBg: 'bg-emerald-500 text-white',
                  titleColor: 'text-emerald-900',
                  subColor: 'text-emerald-700',
                  title: 'งานนี้ได้รับการอนุมัติผ่านแล้ว',
                  subtitle: 'ตรวจเสร็จสิ้นเรียบร้อย ไม่สามารถกดอนุมัติซ้ำได้',
                  Icon: CheckCircle2
              }
            : isRevise
              ? {
                    wrapper: 'bg-rose-50/90 border-rose-200/80',
                    iconBg: 'bg-rose-500 text-white',
                    titleColor: 'text-rose-900',
                    subColor: 'text-rose-700',
                    title: 'งานนี้ถูกส่งกลับแก้ไขแล้ว',
                    subtitle: 'อยู่ระหว่างรอทีมงานปรับแก้และส่งตรวจรอบถัดไป',
                    Icon: Wrench
                }
              : {
                    wrapper: 'bg-slate-100/90 border-slate-200',
                    iconBg: 'bg-slate-500 text-white',
                    titleColor: 'text-slate-800',
                    subColor: 'text-slate-600',
                    title: 'รอบตรวจนี้หมดเวลา (SLA Expired)',
                    subtitle: 'ระบบดีดกลับงานอัตโนมัติเนื่องจากเลยระยะเวลารอตรวจ',
                    Icon: Clock
                };

        const StatusIcon = bannerTheme.Icon;

        return (
            <div className={`rounded-2xl border p-4 space-y-3 ${bannerTheme.wrapper}`}>
                <div className="flex items-start gap-3">
                    <div className={`p-2 rounded-xl shrink-0 shadow-xs ${bannerTheme.iconBg}`}>
                        <StatusIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h4 className={`text-sm font-bold leading-snug ${bannerTheme.titleColor}`}>
                            {bannerTheme.title}
                        </h4>
                        <p className={`text-xs mt-0.5 ${bannerTheme.subColor}`}>
                            {bannerTheme.subtitle}
                        </p>
                    </div>
                </div>

                {/* Reviewer & Grading Summary */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-black/5">
                    {reviewer && (
                        <div className="flex items-center gap-2 bg-white/85 px-2.5 py-1.5 rounded-xl border border-white shadow-2xs">
                            <img
                                src={reviewer.avatarUrl}
                                alt={reviewer.name}
                                className="w-5 h-5 rounded-full object-cover border border-slate-200"
                            />
                            <span className="text-xs font-semibold text-slate-700">
                                ตรวจโดย: <span className="font-bold text-slate-900">{reviewer.name}</span>
                            </span>
                        </div>
                    )}

                    {review.qualityScore !== undefined && review.qualityScore > 0 && (
                        <div className="flex items-center gap-1.5 bg-amber-50/95 px-2.5 py-1.5 rounded-xl border border-amber-200/70 text-amber-800 text-xs font-bold tabular-nums">
                            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                            <span>คุณภาพ {review.qualityScore}/5</span>
                        </div>
                    )}

                    {review.manualBonus !== undefined && review.manualBonus !== 0 && (
                        <div className="flex items-center gap-1 bg-indigo-50/95 px-2.5 py-1.5 rounded-xl border border-indigo-200/70 text-indigo-700 text-xs font-bold tabular-nums">
                            <span>
                                โบนัส {review.manualBonus > 0 ? `+${review.manualBonus}` : review.manualBonus} XP
                            </span>
                        </div>
                    )}
                </div>

                {/* Feedback Categories */}
                {review.feedbackCategories && review.feedbackCategories.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                        {review.feedbackCategories.map(cat => (
                            <span
                                key={cat}
                                className="px-2 py-0.5 rounded-lg bg-white/80 border border-slate-200/80 text-[11px] font-semibold text-slate-600"
                            >
                                {cat}
                            </span>
                        ))}
                    </div>
                )}

                {/* Feedback Message */}
                {review.feedback && (
                    <div className="bg-white/80 rounded-xl p-3 border border-white/90 flex items-start gap-2.5">
                        <MessageSquare className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                            <span className="text-[11px] font-bold text-slate-500 block mb-0.5">
                                ความเห็นจากผู้ตรวจ
                            </span>
                            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                                {review.feedback}
                            </p>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    // 2. PENDING ASSIGNED REVIEWER BANNER
    if (reviewer && isAssignedToMe) {
        return (
            <div className="rounded-2xl bg-indigo-50/80 border border-indigo-200/70 px-3.5 py-2.5 flex items-center gap-2.5">
                <UserCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                <p className="text-xs font-semibold text-indigo-800">
                    งานนี้ระบุชื่อ <span className="font-bold">{reviewer.name} (คุณ)</span> เป็นผู้ตรวจหลัก
                </p>
            </div>
        );
    }

    if (reviewer && isAssignedToOther) {
        return (
            <div className="rounded-2xl bg-amber-50/85 border border-amber-200/80 px-3.5 py-2.5 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="text-xs font-semibold text-amber-900 leading-relaxed">
                    งานนี้ระบุให้ <span className="font-bold">{reviewer.name}</span> เป็นผู้ตรวจ — คุณสามารถกดตรวจแทนได้ ระบบจะส่งแจ้งเตือนให้ผู้ตรวจเดิมทราบอัตโนมัติ
                </p>
            </div>
        );
    }

    return null;
};

export default QuickReviewStatusBanner;
