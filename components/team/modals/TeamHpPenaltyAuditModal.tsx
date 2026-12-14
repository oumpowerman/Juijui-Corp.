import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { X, History, ChevronLeft, UserCheck } from 'lucide-react';
import {
  TeamHpPenaltyAuditModalProps,
  PenaltyCategoryFilter,
  AuditTabMode,
  MemberSortMode,
  FrequencyBucketKey
} from './hp-audit/hpAuditTypes';
import { useMemberHpAuditData } from './hp-audit/useMemberHpAuditData';
import HpAuditMemberSidebar from './hp-audit/HpAuditMemberSidebar';
import HpAuditSummaryHeader from './hp-audit/HpAuditSummaryHeader';
import HpLedgerStatementTab from './hp-audit/HpLedgerStatementTab';
import HpDeathSnapshotTab from './hp-audit/HpDeathSnapshotTab';

// Re-export shared types for backward compatibility
export type {
  PenaltyCategoryFilter,
  AuditTabMode,
  MemberSortMode,
  FrequencyBucketKey,
  TeamHpPenaltyAuditModalProps
};

const backdropVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] as const }
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.16, ease: [0.16, 1, 0.3, 1] as const }
  }
};

const modalDialogVariants: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: 20 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] as const }
  },
  exit: {
    opacity: 0,
    scale: 0.96,
    y: 16,
    transition: { duration: 0.16, ease: [0.16, 1, 0.3, 1] as const }
  }
};

const tabPanelVariants: Variants = {
  hidden: { opacity: 0, y: 6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.18, ease: [0.16, 1, 0.3, 1] as const }
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: 0.12, ease: [0.16, 1, 0.3, 1] as const }
  }
};

const TeamHpPenaltyAuditModal: React.FC<TeamHpPenaltyAuditModalProps> = ({
  isOpen,
  onClose,
  users,
  initialUserId
}) => {
  const [mounted, setMounted] = useState<boolean>(false);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [memberSearch, setMemberSearch] = useState<string>('');
  const [memberSort, setMemberSort] = useState<MemberSortMode>('RISK');
  const [activeTab, setActiveTab] = useState<AuditTabMode>('HP_LOGS');
  const [categoryFilter, setCategoryFilter] = useState<PenaltyCategoryFilter>('ALL');
  const [mobileView, setMobileView] = useState<'members' | 'detail'>('members');

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  // Filter & sort active members
  const sortedMembers = useMemo(() => {
    const activeList = users.filter((u) => u.isActive !== false && u.isApproved !== false);
    const q = memberSearch.trim().toLowerCase();
    const filtered = q
      ? activeList.filter(
          (u) =>
            (u.name || '').toLowerCase().includes(q) ||
            (u.position || '').toLowerCase().includes(q) ||
            (u.email || '').toLowerCase().includes(q)
        )
      : activeList;

    return [...filtered].sort((a, b) => {
      if (memberSort === 'RISK') {
        const hpA = a.hp ?? 100;
        const hpB = b.hp ?? 100;
        // Put negative / zero HP first, then highest deathCount, then lowest HP
        if ((hpA <= 0) !== (hpB <= 0)) return hpA <= 0 ? -1 : 1;
        const deathDiff = (b.deathCount || 0) - (a.deathCount || 0);
        if (deathDiff !== 0) return deathDiff;
        if (hpA !== hpB) return hpA - hpB;
      }
      return (a.name || '').localeCompare(b.name || '', 'th');
    });
  }, [users, memberSearch, memberSort]);

  const selectedMember = useMemo(
    () => users.find((u) => u.id === selectedUserId) || null,
    [users, selectedUserId]
  );

  // Set initial selection when modal opens:
  // - If opened directly from Team Controls menu (initialUserId is null/empty):
  //   keep selectedUserId empty ('') and expand the left sidebar so the right panel stays clean.
  // - If opened from a specific member's profile card (initialUserId provided):
  //   select that member and auto-collapse the left sidebar to maximize reading space.
  useEffect(() => {
    if (!isOpen) return;

    if (initialUserId && users.some((u) => u.id === initialUserId)) {
      setSelectedUserId(initialUserId);
      setIsSidebarCollapsed(true);
      setMobileView('detail');
    } else {
      setSelectedUserId('');
      setIsSidebarCollapsed(false);
      setMobileView('members');
    }
  }, [isOpen, initialUserId, users]);

  // Reset modal transient states on close
  useEffect(() => {
    if (!isOpen) {
      setSelectedUserId('');
      setIsSidebarCollapsed(false);
      setMemberSearch('');
      setCategoryFilter('ALL');
      setActiveTab('HP_LOGS');
      setMobileView('members');
    }
  }, [isOpen]);

  // Keyboard Escape support
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const {
    page,
    setPage,
    totalCount,
    totalPages,
    rangeStart,
    rangeEnd,
    paginatedRows,
    fullLedgerCount,
    frequencySummaries,
    totalDeductCount,
    totalRawHpLost,
    totalRawHpHealed,
    totalCappedOverHeal,
    isLogsLoading,
    logsError,
    expandedLogId,
    setExpandedLogId,
    fetchMemberHpTimeline,
    deathLogs,
    selectedDeathLog,
    setSelectedDeathLog,
    isDeathLoading,
    expandedDeathPenaltyIdx,
    setExpandedDeathPenaltyIdx,
    deathSnapshotPenalties
  } = useMemberHpAuditData({
    isOpen,
    selectedMember,
    activeTab,
    categoryFilter
  });

  if (!mounted || typeof document === 'undefined') return null;

  const portalRoot = document.getElementById('portal-root') || document.body;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          key="hp-penalty-audit-modal-overlay"
          className="fixed inset-0 z-[11000] flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6"
        >
          {/* Animated Backdrop with Click Dismissal */}
          <motion.div
            key="hp-penalty-audit-backdrop"
            variants={backdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/65 backdrop-blur-md"
          />

          {/* Main 3-Layer Modal Card */}
          <motion.div
            key="hp-penalty-audit-dialog"
            variants={modalDialogVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full max-w-6xl h-[92vh] sm:h-[88vh] max-h-[860px] flex flex-col bg-white rounded-t-[2rem] sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden"
          >
            {/* 1. RIGID HEADER */}
            <div className="flex-shrink-0 px-4 sm:px-6 py-3.5 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {mobileView === 'detail' && (
                  <button
                    onClick={() => setMobileView('members')}
                    className="md:hidden p-2 -ml-1 text-slate-600 hover:bg-slate-200/70 rounded-xl min-w-[40px] min-h-[40px] flex items-center justify-center transition-colors"
                    title="กลับไปหน้ารายชื่อ"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center shrink-0">
                  <History className="w-5 h-5 text-rose-600" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                    สมุดเดินบัญชี HP (Running Balance) & ความถี่สะสมรายบุคคล
                  </h2>
                  <p className="text-xs text-slate-500 font-normal truncate">
                    สำหรับผู้บริหาร (CEO) และผู้ดูแลระบบ (Admin) · รองรับการไล่ยอดคงเหลือสะสมและค่าเลือดติดลบ (Overkill)
                  </p>
                </div>
              </div>

              <button
                onClick={onClose}
                className="p-2.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-xl min-w-[40px] min-h-[40px] flex items-center justify-center transition-colors shrink-0"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 2. SCROLLABLE / SPLIT BODY */}
            <div className="flex-1 flex overflow-hidden min-h-0">
              {/* LEFT SIDEBAR: MEMBER LIST (Auto-collapses once a member is selected) */}
              <HpAuditMemberSidebar
                mobileView={mobileView}
                isCollapsed={isSidebarCollapsed}
                onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
                memberSearch={memberSearch}
                onMemberSearchChange={setMemberSearch}
                memberSort={memberSort}
                onMemberSortChange={setMemberSort}
                sortedMembers={sortedMembers}
                selectedUserId={selectedUserId}
                onSelectMember={(userId) => {
                  setSelectedUserId(userId);
                  setIsSidebarCollapsed(true);
                  setMobileView('detail');
                }}
              />

              {/* RIGHT MAIN PANEL: SELECTED MEMBER AUDIT */}
              <div
                className={`${
                  mobileView === 'detail' ? 'flex' : 'hidden md:flex'
                } flex-1 flex-col min-w-0 min-h-0 bg-white`}
              >
                {selectedMember ? (
                  <>
                    <HpAuditSummaryHeader
                      selectedMember={selectedMember}
                      isSidebarCollapsed={isSidebarCollapsed}
                      onExpandSidebar={() => setIsSidebarCollapsed(false)}
                      activeTab={activeTab}
                      onTabChange={setActiveTab}
                      categoryFilter={categoryFilter}
                      onCategoryFilterChange={setCategoryFilter}
                      fullLedgerCount={fullLedgerCount}
                      deathLogsCount={deathLogs.length}
                      frequencySummaries={frequencySummaries}
                      totalDeductCount={totalDeductCount}
                      totalRawHpLost={totalRawHpLost}
                      totalRawHpHealed={totalRawHpHealed}
                      totalCappedOverHeal={totalCappedOverHeal}
                    />

                    <AnimatePresence mode="wait" initial={false}>
                      {activeTab === 'HP_LOGS' ? (
                        <motion.div
                          key={`hp-logs-${selectedMember.id}`}
                          variants={tabPanelVariants}
                          initial="hidden"
                          animate="visible"
                          exit="exit"
                          className="flex-1 flex flex-col min-h-0"
                        >
                          <HpLedgerStatementTab
                            memberName={selectedMember.name}
                            isLogsLoading={isLogsLoading}
                            logsError={logsError}
                            onRetry={fetchMemberHpTimeline}
                            paginatedRows={paginatedRows}
                            expandedLogId={expandedLogId}
                            onToggleExpandLog={(logId) =>
                              setExpandedLogId(expandedLogId === logId ? null : logId)
                            }
                            page={page}
                            totalPages={totalPages}
                            totalCount={totalCount}
                            rangeStart={rangeStart}
                            rangeEnd={rangeEnd}
                            onPageChange={setPage}
                          />
                        </motion.div>
                      ) : (
                        <motion.div
                          key={`death-snapshots-${selectedMember.id}`}
                          variants={tabPanelVariants}
                          initial="hidden"
                          animate="visible"
                          exit="exit"
                          className="flex-1 flex flex-col min-h-0"
                        >
                          <HpDeathSnapshotTab
                            isDeathLoading={isDeathLoading}
                            deathLogs={deathLogs}
                            selectedDeathLog={selectedDeathLog}
                            onSelectDeathLog={(log) => {
                              setSelectedDeathLog(log);
                              setExpandedDeathPenaltyIdx(null);
                            }}
                            deathSnapshotPenalties={deathSnapshotPenalties}
                            expandedDeathPenaltyIdx={expandedDeathPenaltyIdx}
                            onToggleExpandPenalty={(idx) =>
                              setExpandedDeathPenaltyIdx(
                                expandedDeathPenaltyIdx === idx ? null : idx
                              )
                            }
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                    <div className="w-16 h-16 rounded-3xl bg-slate-50 border border-slate-200/80 flex items-center justify-center mb-4">
                      <UserCheck className="w-7 h-7 text-slate-400" />
                    </div>
                    <p className="text-base font-bold text-slate-700">
                      ยังไม่ได้เลือกสมาชิกในทีม
                    </p>
                    <p className="text-xs text-slate-500 font-normal mt-1 max-w-sm">
                      คลิกเลือกสมาชิกจากแถบรายชื่อด้านซ้าย เพื่อเปิดดูสมุดเดินบัญชี HP (Running Balance) และสรุปความถี่สะสมรายบุคคล
                    </p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    portalRoot
  );
};

export default TeamHpPenaltyAuditModal;
