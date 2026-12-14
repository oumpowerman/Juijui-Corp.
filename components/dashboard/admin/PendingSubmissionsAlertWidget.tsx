import React, { useState } from 'react';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import {
    BellRing,
    ArrowUpRight,
    ChevronDown,
    ChevronUp,
    AlertCircle,
    RefreshCw,
    Sparkles
} from 'lucide-react';
import { Channel, MasterOption, Task, User } from '../../../types';
import {
    useAdminPendingReviews,
    EnrichedPendingReview
} from '../../../hooks/useAdminPendingReviews';
import { useQualityActions } from '../../../hooks/useQualityActions';
import { useGlobalDialog } from '../../../context/GlobalDialogContext';
import { useTaskContext } from '../../../context/TaskContext';
import PendingSubmissionCard from './PendingSubmissionCard';
import QuickReviewModal from '../../quality-gate/QuickReviewModal';
import ReviewActionModal from '../../quality-gate/ReviewActionModal';

interface PendingSubmissionsAlertWidgetProps {
    tasks: Task[];
    channels: Channel[];
    users: User[];
    masterOptions: MasterOption[];
    currentUser: User;
    onEditTask: (task: Task) => void;
    onNavigateToQualityGate?: () => void;
}

const DEFAULT_VISIBLE_LIMIT = 3;

const stripContainerVariants: Variants = {
    hidden: {
        opacity: 0,
        height: 0,
        marginBottom: 0,
        overflow: 'hidden'
    },
    visible: {
        opacity: 1,
        height: 'auto',
        marginBottom: 32,
        transition: {
            height: { duration: 0.32, ease: [0.16, 1, 0.3, 1] as const },
            opacity: { duration: 0.24, ease: 'easeOut' },
            marginBottom: { duration: 0.32, ease: [0.16, 1, 0.3, 1] as const }
        }
    },
    exit: {
        opacity: 0,
        height: 0,
        marginBottom: 0,
        overflow: 'hidden',
        transition: {
            height: { duration: 0.28, ease: [0.16, 1, 0.3, 1] as const },
            opacity: { duration: 0.18, ease: 'easeIn' },
            marginBottom: { duration: 0.28, ease: [0.16, 1, 0.3, 1] as const }
        }
    }
};

const PendingSubmissionsAlertWidget: React.FC<PendingSubmissionsAlertWidgetProps> = ({
    tasks,
    channels,
    users,
    masterOptions,
    currentUser,
    onEditTask,
    onNavigateToQualityGate
}) => {
    const {
        filteredReviews,
        totalPendingCount,
        myPendingCount,
        overdueCount,
        newArrivalCount,
        scope,
        setScope,
        isLoading,
        error,
        isDemoMode,
        dismissHighlight,
        verifyReviewStillPending,
        markReviewResolvedLocally,
        updateReviewStatus,
        refetch
    } = useAdminPendingReviews({ tasks, currentUser });

    const { handleConfirmAction, isProcessing } = useQualityActions();
    const { showConfirm, showAlert } = useGlobalDialog();
    const { setTasks } = useTaskContext();

    const [isExpanded, setIsExpanded] = useState(false);

    // Layer 1: Quick Review Inspection Modal state
    const [inspectReview, setInspectReview] = useState<EnrichedPendingReview | null>(null);

    // Layer 2: Instant Pass / Revise Grading & Feedback Modal state
    const [quickModal, setQuickModal] = useState<{
        isOpen: boolean;
        type: 'PASS' | 'REVISE' | null;
        review: EnrichedPendingReview | null;
        originalReviewerId?: string | null;
        originalReviewerName?: string;
    }>({
        isOpen: false,
        type: null,
        review: null
    });

    const handleInspect = (review: EnrichedPendingReview) => {
        dismissHighlight(review.id);
        setInspectReview(review);
    };

    const handleQuickAction = async (
        review: EnrichedPendingReview,
        action: 'PASS' | 'REVISE'
    ) => {
        dismissHighlight(review.id);

        let originalReviewerName: string | undefined;
        if (review.reviewerId && review.reviewerId !== currentUser.id) {
            const assignedReviewer = users.find(u => u.id === review.reviewerId);
            originalReviewerName = assignedReviewer?.name || 'ผู้ตรวจท่านอื่น';
            const actionLabel = action === 'PASS' ? 'อนุมัติผ่าน (Pass)' : 'ส่งกลับแก้ไข (Revise)';
            const confirmed = await showConfirm(
                `งาน "${review.task.title}" ถูกส่งระบุให้ "${originalReviewerName}" เป็นผู้ตรวจ\n\nคุณต้องการดำเนินการ "${actionLabel}" แทนใช่หรือไม่? (ระบบจะส่งแจ้งเตือนให้ ${originalReviewerName} ทราบอัตโนมัติ)`,
                'ยืนยันการตรวจงานแทน'
            );
            if (!confirmed) return;
        }

        setQuickModal({
            isOpen: true,
            type: action,
            review,
            originalReviewerId: review.reviewerId,
            originalReviewerName
        });
    };

    const handleConfirmQuickModal = async (
        feedback?: string,
        adjustment: number = 0,
        qualityScore?: number,
        categories?: string[]
    ) => {
        if (!quickModal.review || !quickModal.type) return;

        const targetReview = quickModal.review;
        const action = quickModal.type;

        // Concurrency guard: verify review is still pending before committing
        const stillPending = await verifyReviewStillPending(targetReview.id);
        if (!stillPending) {
            setQuickModal({ isOpen: false, type: null, review: null });
            await refetch();
            await showAlert(
                'งานนี้ได้รับการตรวจสอบไปแล้วโดยผู้ตรวจท่านอื่น ระบบได้อัปเดตคิวล่าสุดให้แล้วครับ',
                'ตรวจงานไปแล้ว'
            );
            return;
        }

        if (isDemoMode) {
            await updateReviewStatus(
                targetReview.id,
                action === 'PASS' ? 'PASSED' : 'REVISE',
                feedback,
                currentUser.id,
                qualityScore,
                categories,
                adjustment
            );
            setTasks(prev =>
                prev.map(t =>
                    t.id === targetReview.taskId
                        ? { ...t, status: action === 'PASS' ? 'DONE' : 'DOING' }
                        : t
                )
            );
            setQuickModal({ isOpen: false, type: null, review: null });
            return;
        }

        const success = await handleConfirmAction(
            targetReview.id,
            action,
            targetReview.taskId,
            targetReview.task,
            feedback,
            updateReviewStatus,
            currentUser.id,
            adjustment,
            targetReview.scheduledAt,
            qualityScore,
            categories,
            quickModal.originalReviewerId,
            currentUser.name
        );

        if (success) {
            markReviewResolvedLocally(targetReview.id, action === 'PASS' ? 'PASSED' : 'REVISE');
            setQuickModal({ isOpen: false, type: null, review: null });
        }
    };

    const shouldRenderWidget = !isLoading && (totalPendingCount > 0 || Boolean(error));
    const visibleReviews = isExpanded
        ? filteredReviews
        : filteredReviews.slice(0, DEFAULT_VISIBLE_LIMIT);
    const hiddenCount = Math.max(0, filteredReviews.length - DEFAULT_VISIBLE_LIMIT);

    return (
        <>
            <AnimatePresence initial={false}>
                {shouldRenderWidget && (
                    <motion.section
                        key="pending-submissions-alert-strip"
                        variants={stripContainerVariants}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        aria-label="แจ้งเตือนงานส่งตรวจรอตรวจสอบ"
                        className="w-full"
                    >
                        {error && totalPendingCount === 0 ? (
                            <div className="rounded-2xl bg-rose-50/90 backdrop-blur-md border border-rose-200/80 px-4 py-3 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                                    <p className="text-xs sm:text-sm font-semibold text-rose-800 truncate">
                                        โหลดคิวงานส่งตรวจไม่สำเร็จ: {error}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={refetch}
                                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                                >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                    ลองใหม่
                                </button>
                            </div>
                        ) : (
                            <div className="rounded-3xl bg-gradient-to-r from-amber-50/95 via-white/90 to-orange-50/90 backdrop-blur-xl border border-amber-200/90 shadow-lg shadow-amber-900/5 p-4 sm:p-5">
                                {/* Compact Single-Row Header */}
                                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-10 h-10 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-sm shadow-amber-500/30 shrink-0">
                                            <BellRing className="w-5 h-5" />
                                        </div>

                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                                                    งานส่งตรวจรอตรวจสอบ
                                                </h3>

                                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-amber-500 text-white text-xs font-bold tabular-nums shrink-0">
                                                    {totalPendingCount} รายการ
                                                </span>

                                                {newArrivalCount > 0 && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 border border-amber-300/80 text-[11px] font-bold tabular-nums shrink-0">
                                                        <Sparkles className="w-3 h-3" />
                                                        เพิ่งส่งเข้ามาใหม่ {newArrivalCount}
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5 tabular-nums">
                                                <span>กดที่การ์ดเพื่อเปิดหน้าต่างตรวจงาน QC</span>
                                                {overdueCount > 0 && (
                                                    <>
                                                        <span className="text-slate-300">·</span>
                                                        <span className="text-rose-600 font-semibold">
                                                            เกินกำหนด {overdueCount} รายการ
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Right Controls: Scope Toggle + Jump to Quality Gate */}
                                    <div className="flex items-center gap-2 shrink-0">
                                        <div className="inline-flex items-center p-1 rounded-xl bg-amber-100/70 border border-amber-200/70">
                                            <button
                                                type="button"
                                                onClick={() => setScope('ALL')}
                                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold tabular-nums transition-colors ${
                                                    scope === 'ALL'
                                                        ? 'bg-white text-amber-800 shadow-xs'
                                                        : 'text-amber-900/70 hover:text-amber-950'
                                                }`}
                                            >
                                                ทั้งหมด ({totalPendingCount})
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setScope('MINE')}
                                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold tabular-nums transition-colors ${
                                                    scope === 'MINE'
                                                        ? 'bg-white text-amber-800 shadow-xs'
                                                        : 'text-amber-900/70 hover:text-amber-950'
                                                }`}
                                            >
                                                ส่งถึงฉัน ({myPendingCount})
                                            </button>
                                        </div>

                                        {onNavigateToQualityGate && (
                                            <button
                                                type="button"
                                                onClick={onNavigateToQualityGate}
                                                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/90 hover:bg-amber-50 text-slate-700 hover:text-amber-800 border border-amber-200/80 text-xs font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                                            >
                                                <span className="hidden sm:inline">ห้องตรวจงาน</span>
                                                <ArrowUpRight className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Cards Grid or Filtered-Empty Fallback */}
                                {filteredReviews.length === 0 ? (
                                    <div className="rounded-2xl bg-white/80 border border-amber-100 px-4 py-5 flex flex-col sm:flex-row items-center justify-between gap-3">
                                        <p className="text-xs sm:text-sm font-medium text-slate-600">
                                            ไม่มีงานส่งตรวจที่ระบุชื่อถึงคุณโดยตรงในขณะนี้ (มีงานรอตรวจของทีมทั้งหมด{' '}
                                            <span className="font-bold text-amber-700 tabular-nums">
                                                {totalPendingCount}
                                            </span>{' '}
                                            รายการ)
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => setScope('ALL')}
                                            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shrink-0 transition-colors"
                                        >
                                            ดูงานทั้งหมดของทีม
                                        </button>
                                    </div>
                                ) : (
                                    <>
                                        <div
                                            className={`grid grid-cols-1 gap-3.5 ${
                                                visibleReviews.length === 1
                                                    ? 'md:grid-cols-1 lg:grid-cols-2'
                                                    : visibleReviews.length === 2
                                                        ? 'md:grid-cols-2'
                                                        : 'md:grid-cols-2 xl:grid-cols-3'
                                            }`}
                                        >
                                            <AnimatePresence mode="popLayout">
                                                {visibleReviews.map(review => (
                                                    <PendingSubmissionCard
                                                        key={review.id}
                                                        review={review}
                                                        channels={channels}
                                                        users={users}
                                                        onInspect={handleInspect}
                                                        onQuickAction={handleQuickAction}
                                                        disabled={isProcessing}
                                                    />
                                                ))}
                                            </AnimatePresence>
                                        </div>

                                        {hiddenCount > 0 && (
                                            <div className="mt-3.5 flex justify-center">
                                                <button
                                                    type="button"
                                                    onClick={() => setIsExpanded(prev => !prev)}
                                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/85 hover:bg-amber-100/70 text-amber-800 border border-amber-200/80 text-xs font-bold tabular-nums transition-colors"
                                                >
                                                    {isExpanded ? (
                                                        <>
                                                            <ChevronUp className="w-3.5 h-3.5" />
                                                            ย่อรายการ
                                                        </>
                                                    ) : (
                                                        <>
                                                            <ChevronDown className="w-3.5 h-3.5" />
                                                            แสดงงานรอตรวจเพิ่มเติม (+{hiddenCount} รายการ)
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        )}
                    </motion.section>
                )}
            </AnimatePresence>

            {/* Full Inspection QC Modal (View links, submission notes, XP preview, Pass/Revise) */}
            <QuickReviewModal
                isOpen={Boolean(inspectReview)}
                taskId={inspectReview?.taskId || null}
                onClose={() => setInspectReview(null)}
                onOpenFullTask={task => {
                    setInspectReview(null);
                    onEditTask(task);
                }}
                onGoToQualityGate={onNavigateToQualityGate}
                tasks={tasks}
                users={users}
                channels={channels}
                masterOptions={masterOptions}
                currentUser={currentUser}
                demoReviewOverride={isDemoMode ? inspectReview : undefined}
                onDecisionComplete={(reviewId, action) => {
                    const nextStatus = action === 'PASS' ? 'PASSED' : 'REVISE';
                    if (isDemoMode) {
                        void updateReviewStatus(reviewId, nextStatus);
                        if (inspectReview) {
                            setTasks(prev =>
                                prev.map(t =>
                                    t.id === inspectReview.taskId
                                        ? { ...t, status: action === 'PASS' ? 'DONE' : 'DOING' }
                                        : t
                                )
                            );
                        }
                    } else {
                        markReviewResolvedLocally(reviewId, nextStatus);
                    }
                    setInspectReview(null);
                }}
            />

            {/* Direct Instant Pass/Revise Confirmation Modal */}
            <ReviewActionModal
                isOpen={quickModal.isOpen}
                actionType={quickModal.type}
                task={quickModal.review?.task}
                submissionDate={quickModal.review?.scheduledAt}
                masterOptions={masterOptions}
                onClose={() => setQuickModal({ isOpen: false, type: null, review: null })}
                onConfirm={handleConfirmQuickModal}
                isProcessing={isProcessing}
                originalReviewerName={quickModal.originalReviewerName}
            />
        </>
    );
};

export default PendingSubmissionsAlertWidget;
