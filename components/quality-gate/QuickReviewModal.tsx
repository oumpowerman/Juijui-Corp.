import React, { useState, useMemo } from 'react';
import { format, differenceInCalendarDays } from 'date-fns';
import { th } from 'date-fns/locale';
import {
    X,
    ThumbsUp,
    Wrench,
    FileSearch,
    ExternalLink,
    PlayCircle,
    AlertTriangle,
    Info,
    MessageSquare,
    Clock,
    Calendar,
    Star,
    Flame,
    RefreshCw,
    ShieldCheck,
    AlarmClock,
    CalendarCheck,
    Sparkles,
    Paperclip
} from 'lucide-react';
import { Channel, MasterOption, ReviewSession, Task, User } from '../../types';
import BaseModal from '../common/BaseModal';
import ReviewActionModal from './ReviewActionModal';
import QuickReviewStatusBanner from './QuickReviewStatusBanner';
import { useQuickReviewSession } from '../../hooks/useQuickReviewSession';
import { useQualityActions } from '../../hooks/useQualityActions';
import { useGlobalDialog } from '../../context/GlobalDialogContext';
import { useGameConfig } from '../../context/GameConfigContext';
import { calculateTaskXP } from '../../lib/gameLogic';

interface QuickReviewModalProps {
    isOpen: boolean;
    taskId: string | null;
    onClose: () => void;
    onOpenFullTask: (task: Task) => void;
    onGoToQualityGate?: () => void;
    tasks: Task[];
    users: User[];
    channels: Channel[];
    masterOptions: MasterOption[];
    currentUser: User;
    demoReviewOverride?: ReviewSession | null;
    onDecisionComplete?: (reviewId: string, action: 'PASS' | 'REVISE') => void;
}

const QuickReviewModal: React.FC<QuickReviewModalProps> = ({
    isOpen,
    taskId,
    onClose,
    onOpenFullTask,
    onGoToQualityGate,
    tasks,
    users,
    channels,
    masterOptions,
    currentUser,
    demoReviewOverride,
    onDecisionComplete
}) => {
    const { config } = useGameConfig();
    const { showConfirm, showAlert } = useGlobalDialog();
    const { handleConfirmAction, isProcessing } = useQualityActions();

    const {
        review: sessionReview,
        task: sessionTask,
        isLoading: sessionLoading,
        notFound: sessionNotFound,
        refetch,
        verifyReviewStillPending,
        updateReviewStatus
    } = useQuickReviewSession({ taskId, tasks, isOpen: isOpen && !demoReviewOverride });

    const review = demoReviewOverride ?? sessionReview;
    const task = demoReviewOverride?.task ?? sessionTask;
    const isLoading = demoReviewOverride ? false : sessionLoading;
    const notFound = demoReviewOverride ? !demoReviewOverride.task : sessionNotFound;

    const [actionModal, setActionModal] = useState<{
        isOpen: boolean;
        type: 'PASS' | 'REVISE' | null;
        originalReviewerId?: string | null;
        originalReviewerName?: string;
    }>({
        isOpen: false,
        type: null
    });

    const canReview = useMemo(() => {
        if (!currentUser) return false;
        return (
            currentUser.role === 'ADMIN' ||
            ['Senior', 'Manager', 'Head'].some(role => (currentUser.position || '').includes(role))
        );
    }, [currentUser]);

    const channelName = useMemo(() => {
        if (!task?.channelId) return null;
        return channels.find(c => c.id === task.channelId)?.name || null;
    }, [channels, task?.channelId]);

    const assignees = useMemo(() => {
        if (!task) return [];
        const rawIds = [
            ...(task.assigneeIds || []),
            ...(task.ideaOwnerIds || []),
            ...(task.editorIds || [])
        ];
        const uniqueIds = Array.from(new Set(rawIds.filter(Boolean)));
        return uniqueIds
            .map(id => users.find(u => u.id === id))
            .filter(Boolean) as User[];
    }, [task, users]);

    const baseXP = useMemo(() => {
        if (!task) return 0;
        if ((task.sla_revert_count || 0) >= 3) return 0;
        const calc = calculateTaskXP(task, review?.scheduledAt, config);
        if (review?.status === 'PASSED' && review.manualBonus !== undefined) {
            return Math.max(0, calc.total + review.manualBonus);
        }
        return calc.total;
    }, [task, review?.scheduledAt, review?.status, review?.manualBonus, config]);

    const punctualityBadge = useMemo(() => {
        if (!task?.endDate || !review?.scheduledAt) return null;
        const submitDate = new Date(review.scheduledAt);
        const deadlineDate = new Date(task.endDate);
        submitDate.setHours(0, 0, 0, 0);
        deadlineDate.setHours(0, 0, 0, 0);
        const diff = differenceInCalendarDays(deadlineDate, submitDate);

        if (diff < 0) {
            return {
                label: `ส่งช้า ${Math.abs(diff)} วัน`,
                className: 'bg-rose-50 text-rose-700 border-rose-200',
                Icon: AlarmClock
            };
        }
        if (diff >= 1) {
            return {
                label: 'Early Bird (+Bonus)',
                className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                Icon: Flame
            };
        }
        return {
            label: 'ตรงเวลา (On Time)',
            className: 'bg-sky-50 text-sky-700 border-sky-200',
            Icon: CalendarCheck
        };
    }, [task?.endDate, review?.scheduledAt]);

    // Combine submissionAssetUrl + task.assets without duplicates
    const reviewLinks = useMemo(() => {
        const list: Array<{ id: string; name: string; url: string; isSubmissionLink?: boolean }> = [];
        const seenUrls = new Set<string>();

        if (review?.submissionAssetUrl) {
            const url = review.submissionAssetUrl.trim();
            if (url) {
                seenUrls.add(url);
                list.push({
                    id: 'submission-asset',
                    name: 'ไฟล์ที่แนบตอนส่งตรวจ (Submission Link)',
                    url,
                    isSubmissionLink: true
                });
            }
        }

        if (task?.assets && Array.isArray(task.assets)) {
            [...task.assets].reverse().forEach((asset, idx) => {
                if (!asset?.url || seenUrls.has(asset.url)) return;
                seenUrls.add(asset.url);
                list.push({
                    id: asset.id || `asset-${idx}`,
                    name: asset.name || `ไฟล์แนบ #${idx + 1}`,
                    url: asset.url
                });
            });
        }

        return list;
    }, [review?.submissionAssetUrl, task?.assets]);

    const handleTriggerDecision = async (action: 'PASS' | 'REVISE') => {
        if (!review || !task) return;

        let originalReviewerName: string | undefined;
        if (review.reviewerId && review.reviewerId !== currentUser.id) {
            const assignedReviewer = users.find(u => u.id === review.reviewerId);
            originalReviewerName = assignedReviewer?.name || 'ผู้ตรวจท่านอื่น';
            const actionLabel = action === 'PASS' ? 'อนุมัติผ่าน (Pass)' : 'ส่งกลับแก้ไข (Revise)';
            const confirmed = await showConfirm(
                `งาน "${task.title}" ถูกส่งระบุให้ "${originalReviewerName}" เป็นผู้ตรวจ\n\nคุณต้องการดำเนินการ "${actionLabel}" แทนใช่หรือไม่? (ระบบจะส่งแจ้งเตือนให้ ${originalReviewerName} ทราบอัตโนมัติ)`,
                '⚠️ ยืนยันการตรวจงานแทน'
            );
            if (!confirmed) return;
        }

        setActionModal({
            isOpen: true,
            type: action,
            originalReviewerId: review.reviewerId,
            originalReviewerName
        });
    };

    const handleConfirmReviewAction = async (
        feedback?: string,
        adjustment: number = 0,
        qualityScore?: number,
        categories?: string[]
    ) => {
        if (!review || !task || !actionModal.type) return;

        const decidedAction = actionModal.type;

        if (demoReviewOverride) {
            setActionModal({ isOpen: false, type: null });
            onDecisionComplete?.(review.id, decidedAction);
            return;
        }

        // Concurrency guard: ensure another admin hasn't already reviewed this round
        const stillPending = await verifyReviewStillPending(review.id);
        if (!stillPending) {
            setActionModal({ isOpen: false, type: null });
            await refetch();
            await showAlert(
                'งานรอบนี้ได้รับการตรวจโดยผู้ดูแลท่านอื่นไปเรียบร้อยแล้ว ระบบได้อัปเดตสถานะล่าสุดให้แล้วครับ',
                'ตรวจงานไปแล้ว'
            );
            return;
        }

        const success = await handleConfirmAction(
            review.id,
            decidedAction,
            review.taskId,
            task,
            feedback,
            updateReviewStatus,
            currentUser.id,
            adjustment,
            review.scheduledAt,
            qualityScore,
            categories,
            actionModal.originalReviewerId,
            currentUser.name
        );

        if (success) {
            setActionModal({ isOpen: false, type: null });
            if (onDecisionComplete) {
                onDecisionComplete(review.id, decidedAction);
            } else {
                await refetch();
            }
        }
    };

    const isPendingReview = review?.status === 'PENDING' && Boolean(task);
    const isTaskPenalized = (task?.sla_revert_count || 0) >= 3;

    return (
        <>
            <BaseModal
                isOpen={isOpen}
                onClose={onClose}
                zIndex={9500}
                containerClassName="items-end sm:items-center justify-center p-0 sm:p-4"
                backdropClassName="bg-slate-950/55 backdrop-blur-sm"
                windowClassName="w-full sm:max-w-2xl max-h-[92dvh] sm:max-h-[88vh] flex flex-col bg-white rounded-t-[2rem] sm:rounded-3xl shadow-2xl border border-indigo-100/80 overflow-hidden"
            >
                {/* 1. RIGID HEADER */}
                <div className="flex-shrink-0 px-5 sm:px-6 py-4 bg-gradient-to-r from-indigo-50/90 via-white to-violet-50/80 border-b border-indigo-100/70 flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-100 text-indigo-700 text-[11px] font-bold">
                                <Sparkles className="w-3 h-3" />
                                {review ? `ส่งตรวจรอบที่ ${review.round} (Draft ${review.round})` : 'หน้าต่างตรวจงานด่วน'}
                            </span>

                            {channelName && (
                                <span className="px-2.5 py-0.5 rounded-lg bg-violet-50 text-violet-700 border border-violet-100 text-[11px] font-semibold">
                                    {channelName}
                                </span>
                            )}

                            {punctualityBadge && (
                                <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-[11px] font-semibold tabular-nums ${punctualityBadge.className}`}
                                >
                                    <punctualityBadge.Icon className="w-3 h-3" />
                                    {punctualityBadge.label}
                                </span>
                            )}
                        </div>

                        <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug break-words">
                            {isLoading ? 'กำลังโหลดข้อมูลงานส่งตรวจ...' : task?.title || 'ไม่พบข้อมูลงาน'}
                        </h3>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            onClick={() => refetch()}
                            disabled={isLoading}
                            className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center disabled:opacity-50"
                            title="รีเฟรชสถานะล่าสุด"
                        >
                            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 -mr-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center"
                            title="ปิดหน้าต่าง"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* 2. SCROLLABLE BODY */}
                <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-4 bg-slate-50/40">
                    {isLoading ? (
                        <div className="space-y-3 py-4 animate-pulse">
                            <div className="h-16 bg-indigo-100/50 rounded-2xl" />
                            <div className="h-24 bg-slate-200/60 rounded-2xl" />
                            <div className="grid grid-cols-2 gap-3">
                                <div className="h-16 bg-slate-200/50 rounded-2xl" />
                                <div className="h-16 bg-slate-200/50 rounded-2xl" />
                            </div>
                            <div className="h-20 bg-slate-200/50 rounded-2xl" />
                        </div>
                    ) : notFound || !task ? (
                        <div className="py-10 text-center space-y-3">
                            <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                                <FileSearch className="w-7 h-7" />
                            </div>
                            <div>
                                <p className="text-base font-bold text-slate-800">ไม่พบรายการงานนี้ในระบบแล้ว</p>
                                <p className="text-xs text-slate-500 mt-1">
                                    งานนี้อาจถูกลบออกไปแล้ว หรือย้ายไปอยู่องค์กรอื่น
                                </p>
                            </div>
                            {onGoToQualityGate && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        onClose();
                                        onGoToQualityGate();
                                    }}
                                    className="px-4 py-2 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-bold transition-colors"
                                >
                                    ไปที่ห้องตรวจงานทั้งหมด
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            {/* Status / Already-Reviewed / Assigned Reviewer Banner */}
                            {review ? (
                                <QuickReviewStatusBanner
                                    review={review}
                                    users={users}
                                    currentUser={currentUser}
                                />
                            ) : (
                                <div className="rounded-2xl bg-amber-50/80 border border-amber-200/70 px-4 py-3 flex items-start gap-2.5">
                                    <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                    <p className="text-xs font-medium text-amber-900">
                                        ยังไม่มีประวัติรอบส่งตรวจในห้อง Quality Gate สำหรับงานนี้ คุณสามารถกดปุ่มดูรายละเอียด Task เต็มด้านล่างได้เลย
                                    </p>
                                </div>
                            )}

                            {/* Submitter / Assignees & Timeline Strip */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-2xs space-y-2">
                                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                                        ผู้รับผิดชอบ / ผู้ส่งงาน
                                    </span>
                                    {assignees.length > 0 ? (
                                        <div className="flex flex-wrap gap-1.5">
                                            {assignees.map(member => (
                                                <div
                                                    key={member.id}
                                                    className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200/70 pl-1 pr-2.5 py-1 rounded-full"
                                                >
                                                    <img
                                                        src={member.avatarUrl}
                                                        alt={member.name}
                                                        className="w-5 h-5 rounded-full object-cover"
                                                    />
                                                    <span className="text-xs font-semibold text-slate-700">
                                                        {member.name}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-slate-400">ไม่ระบุผู้รับผิดชอบ</p>
                                    )}
                                </div>

                                <div className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-2xs space-y-1.5">
                                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                                        ไทม์ไลน์ส่งตรวจ
                                    </span>
                                    {review?.scheduledAt && (
                                        <div className="flex items-center gap-2 text-xs text-slate-700 tabular-nums">
                                            <Clock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                            <span>
                                                ส่งเมื่อ:{' '}
                                                <span className="font-bold">
                                                    {format(review.scheduledAt, 'd MMM yy · HH:mm น.', { locale: th })}
                                                </span>
                                            </span>
                                        </div>
                                    )}
                                    {task.endDate && (
                                        <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
                                            <Calendar className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                                            <span>
                                                กำหนดส่ง:{' '}
                                                <span className="font-semibold">
                                                    {format(new Date(task.endDate), 'd MMM yy', { locale: th })}
                                                </span>
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Creator Submission Note */}
                            {review?.submissionNotes && (
                                <div className="bg-indigo-50/75 border border-indigo-200/70 rounded-2xl p-4 flex items-start gap-3">
                                    <div className="p-2 rounded-xl bg-indigo-100 text-indigo-600 shrink-0">
                                        <MessageSquare className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <span className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider block mb-1">
                                            โน้ตจากผู้ส่งงาน (Creator Note)
                                        </span>
                                        <p className="text-sm text-indigo-950 leading-relaxed whitespace-pre-wrap">
                                            {review.submissionNotes}
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* Review Files & Attached Assets */}
                            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-2xs space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                        <Paperclip className="w-4 h-4 text-indigo-500" />
                                        ไฟล์งานและลิงก์สำหรับตรวจ ({reviewLinks.length})
                                    </span>
                                </div>

                                {reviewLinks.length > 0 ? (
                                    <div className="space-y-2">
                                        {reviewLinks.map(link => (
                                            <a
                                                key={link.id}
                                                href={link.url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-all group ${
                                                    link.isSubmissionLink
                                                        ? 'bg-indigo-50/80 border-indigo-200 hover:bg-indigo-100/80 text-indigo-900'
                                                        : 'bg-slate-50/80 border-slate-200/70 hover:bg-indigo-50/50 hover:border-indigo-200 text-slate-800'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <PlayCircle
                                                        className={`w-5 h-5 shrink-0 ${
                                                            link.isSubmissionLink ? 'text-indigo-600' : 'text-slate-500 group-hover:text-indigo-600'
                                                        }`}
                                                    />
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-bold truncate">{link.name}</p>
                                                        <p className="text-[11px] text-slate-500 truncate">{link.url}</p>
                                                    </div>
                                                </div>
                                                <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 shrink-0">
                                                    เปิดดู
                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                </span>
                                            </a>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 px-3.5 py-3 text-xs text-slate-500 text-center">
                                        ยังไม่ได้แนบลิงก์ไฟล์ส่งตรวจ (กดปุ่มดูรายละเอียด Task เต็มเพื่อตรวจสอบเพิ่มเติม)
                                    </div>
                                )}
                            </div>

                            {/* Task Description Preview */}
                            {task.description && (
                                <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-2xs space-y-1.5">
                                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                                        รายละเอียดบรีฟงาน
                                    </span>
                                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap line-clamp-5">
                                        {task.description}
                                    </p>
                                </div>
                            )}

                            {/* Caution & Key Point */}
                            {(task.caution || task.importance) && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {task.caution && (
                                        <div className="bg-amber-50/80 border border-amber-200/70 rounded-2xl p-3.5 flex items-start gap-2.5">
                                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                            <div className="min-w-0">
                                                <span className="text-[11px] font-bold text-amber-700 uppercase block mb-0.5">
                                                    ข้อควรระวัง (Caution)
                                                </span>
                                                <p className="text-xs text-amber-950 leading-relaxed whitespace-pre-wrap">
                                                    {task.caution}
                                                </p>
                                            </div>
                                        </div>
                                    )}
                                    {task.importance && (
                                        <div className="bg-sky-50/80 border border-sky-200/70 rounded-2xl p-3.5 flex items-start gap-2.5">
                                            <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                                            <div className="min-w-0">
                                                <span className="text-[11px] font-bold text-sky-700 uppercase block mb-0.5">
                                                    จุดเน้นสำคัญ (Key Point)
                                                </span>
                                                <p className="text-xs text-sky-950 leading-relaxed whitespace-pre-wrap">
                                                    {task.importance}
                                                </p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* XP & Metrics Strip */}
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                <div
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold tabular-nums ${
                                        isTaskPenalized
                                            ? 'bg-slate-100 text-slate-500 border-slate-200 line-through'
                                            : 'bg-amber-50 text-amber-800 border-amber-200/70'
                                    }`}
                                >
                                    <Star className={`w-3.5 h-3.5 ${isTaskPenalized ? 'text-slate-400' : 'text-amber-500 fill-amber-500'}`} />
                                    <span>{baseXP} XP</span>
                                </div>

                                <span className="px-3 py-1.5 rounded-xl bg-white border border-slate-200/80 text-xs font-semibold text-slate-600">
                                    ความยาก: <span className="font-bold text-slate-800">{task.difficulty || 'MEDIUM'}</span>
                                </span>

                                {task.estimatedHours !== undefined && task.estimatedHours > 0 && (
                                    <span className="px-3 py-1.5 rounded-xl bg-white border border-slate-200/80 text-xs font-semibold text-slate-600 tabular-nums">
                                        ประเมินเวลา: <span className="font-bold text-slate-800">{task.estimatedHours} ชม.</span>
                                    </span>
                                )}

                                {task.sla_revert_count !== undefined && task.sla_revert_count > 0 && (
                                    <span
                                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-bold tabular-nums ${
                                            isTaskPenalized
                                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                                : 'bg-amber-50 text-amber-700 border-amber-200'
                                        }`}
                                    >
                                        <RefreshCw className="w-3.5 h-3.5" />
                                        SLA Revert: {task.sla_revert_count}
                                        {isTaskPenalized && ' (งดแจก XP)'}
                                    </span>
                                )}
                            </div>
                        </>
                    )}
                </div>

                {/* 3. RIGID STICKY FOOTER */}
                <div className="flex-shrink-0 px-5 sm:px-6 py-3.5 bg-white border-t border-slate-100 pb-[max(0.875rem,env(safe-area-inset-bottom))] space-y-2.5">
                    {isPendingReview && canReview ? (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            {/* View Full Task (Opens TaskModal ON TOP at z-10000) */}
                            {task && (
                                <button
                                    type="button"
                                    onClick={() => onOpenFullTask(task)}
                                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 text-sm font-bold transition-colors flex items-center justify-center gap-2 min-h-[44px]"
                                >
                                    <FileSearch className="w-4 h-4" />
                                    <span>ดูรายละเอียด Task เต็ม</span>
                                </button>
                            )}

                            <div className="flex-1 hidden sm:block" />

                            <div className="grid grid-cols-2 sm:flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => handleTriggerDecision('REVISE')}
                                    disabled={isProcessing}
                                    className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-sm font-bold transition-all active:scale-95 flex items-center justify-center gap-1.5 min-h-[44px] disabled:opacity-50"
                                >
                                    <Wrench className="w-4 h-4" />
                                    <span>ส่งแก้ (Revise)</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleTriggerDecision('PASS')}
                                    disabled={isProcessing}
                                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-200/70 text-sm font-bold transition-all active:scale-95 flex items-center justify-center gap-1.5 min-h-[44px] disabled:opacity-50"
                                >
                                    <ThumbsUp className="w-4 h-4" />
                                    <span>อนุมัติ (Pass)</span>
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2">
                            <button
                                type="button"
                                onClick={onClose}
                                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition-colors min-h-[44px]"
                            >
                                ปิดหน้าต่าง
                            </button>

                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                {isPendingReview && !canReview && (
                                    <span className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-500">
                                        <ShieldCheck className="w-4 h-4 text-indigo-400" />
                                        รอผู้มีสิทธิ์ตรวจงานดำเนินการ
                                    </span>
                                )}
                                {task && (
                                    <button
                                        type="button"
                                        onClick={() => onOpenFullTask(task)}
                                        className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-200/70 text-sm font-bold transition-all active:scale-95 flex items-center justify-center gap-2 min-h-[44px]"
                                    >
                                        <FileSearch className="w-4 h-4" />
                                        <span>ดูรายละเอียด Task เต็ม</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </BaseModal>

            {/* Layer 2 (z-9800): Reuse standard ReviewActionModal for Pass/Revise Grading & Feedback */}
            <ReviewActionModal
                isOpen={actionModal.isOpen}
                onClose={() => setActionModal({ isOpen: false, type: null })}
                actionType={actionModal.type}
                task={task || undefined}
                submissionDate={review?.scheduledAt}
                onConfirm={handleConfirmReviewAction}
                masterOptions={masterOptions}
                isProcessing={isProcessing}
                originalReviewerName={actionModal.originalReviewerName}
                zIndexClass="z-[9800]"
            />
        </>
    );
};

export default QuickReviewModal;
