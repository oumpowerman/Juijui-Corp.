import React, { useEffect, useState, useMemo, useCallback } from 'react';
import BaseModal from '../common/BaseModal';
import { TribunalReport, User } from '../../types';
import { useTribunal } from '../../hooks/useTribunal';
import { useToast } from '../../context/ToastContext';

import TribunalRequestsHeader from './tribunal/TribunalRequestsHeader';
import TribunalRequestsFilters, {
    TribunalCategoryFilter,
    TribunalStatusFilter,
    TribunalSortBy
} from './tribunal/TribunalRequestsFilters';
import TribunalRequestsList from './tribunal/TribunalRequestsList';
import TribunalRequestsInspector from './tribunal/TribunalRequestsInspector';
import TribunalRequestsBatchInspector from './tribunal/TribunalRequestsBatchInspector';
import TribunalRequestsBatchBar from './tribunal/TribunalRequestsBatchBar';

interface AdminTribunalReviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    currentUser: User;
    allUsers?: User[];
    initialReportId?: string | null;
}

const FEEDBACK_TEMPLATES: { label: string; text: string }[] = [
    {
        label: '✅ หลักฐานชัด ปรับโทษ + ให้รางวัล',
        text: 'หลักฐานชัดเจน มีการละเลยตารางเวรจริง อนุมัติการปรับโทษและมอบรางวัลแก่ผู้ส่งเรื่อง ⚖️'
    },
    {
        label: '⚠️ หลักฐานอ่อน ปัดตกพร้อมเตือน',
        text: 'หลักฐานยังไม่ชัดเจนเพียงพอสำหรับหักแต้ม ปัดตกคำร้องแต่แจ้งเตือนให้ทีมช่วยกันระมัดระวัง'
    },
    {
        label: '🛡️ ไม่มีเจตนาละเลย ปัดตกคำร้อง',
        text: 'ตรวจสอบแล้วไม่พบเจตนาละเลยหน้าที่หรือพฤติกรรมไม่เหมาะสม ปัดตกคำร้องเรียนนี้'
    },
    {
        label: '🚫 ฟ้องเท็จ / กลั่นแกล้ง หักพลังผู้ร้อง',
        text: 'ถือเป็นการฟ้องเท็จหรือกลั่นแกล้งเพื่อนร่วมงานโดยไม่มีมูลความจริง ระบบทำการตัดพลัง HP ผู้ร้องตามวินัยบริษัท'
    }
];

const AdminTribunalReviewModal: React.FC<AdminTribunalReviewModalProps> = ({
    isOpen,
    onClose,
    currentUser,
    allUsers = [],
    initialReportId = null
}) => {
    const { resolveReport, getReports, isLoading: isActionLoading } = useTribunal(currentUser);
    const { showToast } = useToast();

    const [reports, setReports] = useState<TribunalReport[]>([]);
    const [isLoadingReports, setIsLoadingReports] = useState(false);
    const [selectedReport, setSelectedReport] = useState<TribunalReport | null>(null);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [batchFeedback, setBatchFeedback] = useState('');
    const [isProcessingBatch, setIsProcessingBatch] = useState(false);
    const [isMobileBatchReviewOpen, setIsMobileBatchReviewOpen] = useState(false);

    // Filter and Sort states
    const [searchQuery, setSearchQuery] = useState('');
    const [filterCategory, setFilterCategory] = useState<TribunalCategoryFilter>('ALL');
    const [filterStatus, setFilterStatus] = useState<TribunalStatusFilter>('ALL');
    const [sortBy, setSortBy] = useState<TribunalSortBy>('NEWEST');

    const getReportsRef = React.useRef(getReports);
    useEffect(() => {
        getReportsRef.current = getReports;
    }, [getReports]);

    const loadReportsList = useCallback(async (targetReportId?: string | null) => {
        setIsLoadingReports(true);
        try {
            const data = await getReportsRef.current('ALL');
            const list = data || [];
            setReports(list);

            if (targetReportId) {
                const matched = list.find((r) => r.id === targetReportId);
                if (matched) {
                    setSelectedIds([]);
                    setIsMobileBatchReviewOpen(false);
                    setSelectedReport(matched);
                }
            }
        } catch (error) {
            console.error('Error fetching reports inside modal:', error);
        } finally {
            setIsLoadingReports(false);
        }
    }, []);

    useEffect(() => {
        if (isOpen) {
            if (initialReportId) {
                setSearchQuery('');
                setFilterCategory('ALL');
                setFilterStatus('ALL');
            }
            loadReportsList(initialReportId);
        } else {
            setSelectedReport(null);
            setSelectedIds([]);
            setBatchFeedback('');
            setIsMobileBatchReviewOpen(false);
        }
    }, [isOpen, initialReportId, loadReportsList]);

    // Keep selectedReport and selectedIds synchronized when reports update
    useEffect(() => {
        setSelectedIds((prev) =>
            prev.filter((id) => reports.some((r) => r.id === id && r.status === 'PENDING'))
        );

        setSelectedReport((prev) => {
            if (!prev) return null;
            return reports.find((r) => r.id === prev.id) || null;
        });
    }, [reports]);

    // Reset batch-specific UI state whenever selection is cleared
    useEffect(() => {
        if (selectedIds.length === 0) {
            setBatchFeedback('');
            setIsMobileBatchReviewOpen(false);
        }
    }, [selectedIds.length]);

    const metrics = useMemo(() => {
        const total = reports.length;
        const critical = reports.filter((r) => r.category === 'property' || r.category === 'behavior').length;
        const warning = reports.filter(
            (r) => r.category === 'toilet' || r.category === 'kitchen' || r.category === 'other'
        ).length;

        const counts: Record<string, number> = {};
        reports.forEach((r) => {
            counts[r.category] = (counts[r.category] || 0) + 1;
        });

        let mostCommonCategory = 'ไม่มี';
        let maxCount = 0;
        Object.entries(counts).forEach(([cat, val]) => {
            if (val > maxCount) {
                maxCount = val;
                mostCommonCategory = cat;
            }
        });

        return { total, critical, warning, mostCommonCategory };
    }, [reports]);

    const filteredReports = useMemo(() => {
        let result = [...reports];

        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            result = result.filter((r) => {
                const reporter = allUsers.find((u) => u.id === r.reporter_id);
                const target = r.target_id ? allUsers.find((u) => u.id === r.target_id) : null;
                return (
                    reporter?.name?.toLowerCase().includes(query) ||
                    target?.name?.toLowerCase().includes(query) ||
                    r.description?.toLowerCase().includes(query)
                );
            });
        }

        if (filterCategory !== 'ALL') {
            if (filterCategory === 'CRITICAL_SEVERITY') {
                result = result.filter((r) => r.category === 'property' || r.category === 'behavior');
            } else {
                const targetCat = filterCategory.toLowerCase();
                result = result.filter((r) => r.category === targetCat);
            }
        }

        if (filterStatus !== 'ALL') {
            result = result.filter((r) => r.status === filterStatus);
        }

        if (sortBy === 'NEWEST') {
            result.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        } else if (sortBy === 'OLDEST') {
            result.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        } else if (sortBy === 'REPORTER') {
            result.sort((a, b) => {
                const nameA = allUsers.find((u) => u.id === a.reporter_id)?.name || '';
                const nameB = allUsers.find((u) => u.id === b.reporter_id)?.name || '';
                return nameA.localeCompare(nameB);
            });
        } else if (sortBy === 'TARGET') {
            result.sort((a, b) => {
                const nameA = a.target_id ? (allUsers.find((u) => u.id === a.target_id)?.name || '') : '';
                const nameB = b.target_id ? (allUsers.find((u) => u.id === b.target_id)?.name || '') : '';
                return nameA.localeCompare(nameB);
            });
        }

        return result;
    }, [reports, searchQuery, filterCategory, filterStatus, sortBy, allUsers]);

    const selectedReports = useMemo(() => {
        const idSet = new Set(selectedIds);
        return reports.filter((r) => idSet.has(r.id) && r.status === 'PENDING');
    }, [reports, selectedIds]);

    const isBatchMode = selectedIds.length > 0;
    const isBusy = isActionLoading || isProcessingBatch;

    // Clicking a card switches cleanly to Single Inspection Mode (clearing batch checkboxes)
    const handleInspectReport = (report: TribunalReport | null) => {
        if (report) {
            setSelectedIds([]);
            setIsMobileBatchReviewOpen(false);
        }
        setSelectedReport(report);
    };

    // Ticking a checkbox switches cleanly to Batch Mode (clearing single inspection)
    const toggleSelect = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const target = reports.find((r) => r.id === id);
        if (!target || target.status !== 'PENDING') return;

        setSelectedIds((prev) => {
            const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
            if (next.length > 0) {
                setSelectedReport(null);
            }
            return next;
        });
    };

    const handleSelectAll = () => {
        const pendingFilteredIds = filteredReports
            .filter((r) => r.status === 'PENDING')
            .map((r) => r.id);

        if (pendingFilteredIds.length === 0) return;

        const allAlreadySelected = pendingFilteredIds.every((id) => selectedIds.includes(id));
        if (allAlreadySelected) {
            setSelectedIds([]);
        } else {
            setSelectedReport(null);
            setSelectedIds(pendingFilteredIds);
        }
    };

    const handleRemoveBatchItem = (id: string) => {
        setSelectedIds((prev) => prev.filter((item) => item !== id));
    };

    const handleClearBatchSelection = () => {
        setSelectedIds([]);
        setBatchFeedback('');
        setIsMobileBatchReviewOpen(false);
    };

    const handleResolveReport = async (reportId: string, decision: 'APPROVE' | 'REJECT', feedback: string) => {
        const previousReports = [...reports];
        const previousSelected = selectedReport ? { ...selectedReport } : null;

        const optimisticStatus = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
        setReports((prev) =>
            prev.map((r) => (r.id === reportId ? { ...r, status: optimisticStatus, admin_feedback: feedback } : r))
        );
        if (selectedReport && selectedReport.id === reportId) {
            setSelectedReport((prev) =>
                prev ? { ...prev, status: optimisticStatus, admin_feedback: feedback } : null
            );
        }

        try {
            const { success } = await resolveReport(reportId, decision, feedback);
            if (success) {
                showToast(
                    decision === 'APPROVE'
                        ? 'อนุมัติคำฟ้องและลงบทลงโทษสำเร็จแล้ว ⚖️'
                        : 'ปฏิเสธและปัดตกคำร้องเรียนสำเร็จ',
                    'success'
                );
                await loadReportsList();
            } else {
                setReports(previousReports);
                setSelectedReport(previousSelected);
                showToast('ไม่สามารถทำรายการตัดสินใจได้', 'error');
            }
        } catch (error: unknown) {
            setReports(previousReports);
            setSelectedReport(previousSelected);
            console.error('Error resolving report:', error);
            const message = error instanceof Error ? error.message : String(error);
            showToast('เกิดข้อผิดพลาด: ' + message, 'error');
        }
    };

    const handleBatchResolve = async (decision: 'APPROVE' | 'REJECT') => {
        const targets = selectedReports;
        if (targets.length === 0) return;

        setIsProcessingBatch(true);
        const previousReports = [...reports];
        const previousSelectedIds = [...selectedIds];
        const previousFeedback = batchFeedback;

        const effectiveFeedback =
            previousFeedback.trim() ||
            (decision === 'APPROVE'
                ? 'อนุมัติคำฟ้องแบบกลุ่มโดยผู้ดูแลระบบศาลวินัย ⚖️'
                : 'ปัดตกคำร้องแบบกลุ่มโดยผู้ดูแลระบบศาลวินัย');

        const targetIdSet = new Set(targets.map((r) => r.id));
        const optimisticStatus = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';

        setReports((prev) =>
            prev.map((r) =>
                targetIdSet.has(r.id) ? { ...r, status: optimisticStatus, admin_feedback: effectiveFeedback } : r
            )
        );
        setSelectedIds([]);
        setBatchFeedback('');
        setIsMobileBatchReviewOpen(false);
        setSelectedReport(null);

        let successCount = 0;
        let failCount = 0;
        const failedIds: string[] = [];

        // Run sequentially so gamification HP/JP updates on shared users never race
        for (const rep of targets) {
            try {
                const { success } = await resolveReport(rep.id, decision, effectiveFeedback);
                if (success) {
                    successCount++;
                } else {
                    failCount++;
                    failedIds.push(rep.id);
                }
            } catch (err) {
                console.error('Batch tribunal resolve error for report:', rep.id, err);
                failCount++;
                failedIds.push(rep.id);
            }
        }

        setIsProcessingBatch(false);

        if (successCount > 0) {
            showToast(
                decision === 'APPROVE'
                    ? `อนุมัติฟ้องสำเร็จ ${successCount} คดี ⚖️`
                    : `ปัดตกคำร้องสำเร็จ ${successCount} คดี`,
                'success'
            );
        }

        if (failCount > 0) {
            setReports(previousReports);
            setSelectedIds(failedIds.length > 0 ? failedIds : previousSelectedIds);
            setBatchFeedback(previousFeedback);
            showToast(`มีคดีที่ไม่สามารถดำเนินการได้ ${failCount} คดี กรุณาลองใหม่`, 'error');
        }

        await loadReportsList();
    };

    return (
        <BaseModal
            isOpen={isOpen}
            onClose={onClose}
            closeOnBackdropClick={!isBusy}
            closeOnEscape={!isBusy}
            containerClassName="p-0 sm:p-4"
            backdropClassName="bg-slate-900/40 backdrop-blur-sm"
            windowClassName="bg-white w-full max-w-6xl h-[94vh] sm:h-[90vh] rounded-t-[2rem] sm:rounded-3xl border border-slate-200/80 shadow-2xl flex flex-col overflow-hidden relative"
        >
            {/* 1. Header component */}
            <TribunalRequestsHeader
                reportsCount={reports.filter((r) => r.status === 'PENDING').length}
                metrics={metrics}
                onClose={onClose}
            />

            {/* 2. Advanced filters search bar */}
            <TribunalRequestsFilters
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                filterCategory={filterCategory}
                setFilterCategory={setFilterCategory}
                filterStatus={filterStatus}
                setFilterStatus={setFilterStatus}
                sortBy={sortBy}
                setSortBy={setSortBy}
                reportsLength={reports.length}
                filteredCount={filteredReports.length}
            />

            {/* 3. Responsive Split-Pane Workspace: Master-Detail on mobile, 12-col Split on Desktop */}
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 relative overflow-hidden">
                {/* Left: list of reports container */}
                <div
                    className={`${
                        selectedReport || (isBatchMode && isMobileBatchReviewOpen) ? 'hidden lg:flex' : 'flex'
                    } lg:col-span-5 flex-col min-h-0 h-full`}
                >
                    <TribunalRequestsList
                        filteredReports={filteredReports}
                        allUsers={allUsers}
                        selectedIds={selectedIds}
                        selectedReport={selectedReport}
                        isLoading={isLoadingReports}
                        toggleSelect={toggleSelect}
                        handleSelectAll={handleSelectAll}
                        setSelectedReport={handleInspectReport}
                    />
                </div>

                {/* Right: mutually exclusive Single Inspector vs Batch Summary Inspector */}
                <div
                    className={`${
                        selectedReport || (isBatchMode && isMobileBatchReviewOpen) ? 'flex' : 'hidden lg:flex'
                    } lg:col-span-7 flex-col min-h-0 h-full`}
                >
                    {isBatchMode ? (
                        <TribunalRequestsBatchInspector
                            selectedReports={selectedReports}
                            allUsers={allUsers}
                            feedback={batchFeedback}
                            setFeedback={setBatchFeedback}
                            feedbackTemplates={FEEDBACK_TEMPLATES}
                            isProcessingBatch={isBusy}
                            onRemoveItem={handleRemoveBatchItem}
                            onClearSelection={handleClearBatchSelection}
                            onBackMobile={() => setIsMobileBatchReviewOpen(false)}
                            onBatchResolve={handleBatchResolve}
                        />
                    ) : (
                        <TribunalRequestsInspector
                            selectedReport={selectedReport}
                            allUsers={allUsers}
                            onResolve={handleResolveReport}
                            isProcessing={isBusy}
                            setSelectedReport={handleInspectReport}
                            feedbackTemplates={FEEDBACK_TEMPLATES}
                        />
                    )}
                </div>
            </div>

            {/* Mobile-only compact launcher to open Batch Summary after multi-selecting */}
            {!selectedReport && !isMobileBatchReviewOpen && (
                <TribunalRequestsBatchBar
                    selectedCount={selectedIds.length}
                    isProcessingBatch={isBusy}
                    onClearSelection={handleClearBatchSelection}
                    onOpenBatchReview={() => setIsMobileBatchReviewOpen(true)}
                />
            )}
        </BaseModal>
    );
};

export default AdminTribunalReviewModal;

