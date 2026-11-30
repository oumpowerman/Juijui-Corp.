import { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '../../../../lib/supabase';
import { getActiveOrgIdSync } from '../../../../lib/tenantStorage';
import { handleDeathSequence } from '../../../../lib/gamification/deathSystem';
import { User, HPDeathLog } from '../../../../types';
import {
  AuditTabMode,
  PenaltyCategoryFilter,
  EnrichedDeathSnapshotPenalty
} from './hpAuditTypes';
import { PAGE_SIZE, computeHpRunningLedger } from './hpAuditUtils';

interface UseMemberHpAuditDataParams {
  isOpen: boolean;
  selectedMember: User | null;
  activeTab: AuditTabMode;
  categoryFilter: PenaltyCategoryFilter;
}

export const useMemberHpAuditData = ({
  isOpen,
  selectedMember,
  activeTab,
  categoryFilter
}: UseMemberHpAuditDataParams) => {
  const selectedUserId = selectedMember?.id || '';

  // --- Tab 1: Complete Member HP Timeline & Paginated View State ---
  const [page, setPage] = useState<number>(1);
  const [rawMemberHpLogs, setRawMemberHpLogs] = useState<any[]>([]);
  const [isLogsLoading, setIsLogsLoading] = useState<boolean>(false);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  // --- Tab 2: Death Snapshots (hp_death_logs) State ---
  const [deathLogs, setDeathLogs] = useState<HPDeathLog[]>([]);
  const [selectedDeathLog, setSelectedDeathLog] = useState<HPDeathLog | null>(null);
  const [isDeathLoading, setIsDeathLoading] = useState<boolean>(false);
  const [expandedDeathPenaltyIdx, setExpandedDeathPenaltyIdx] = useState<number | null>(null);

  // Reset pagination when user, category, or modal state changes
  useEffect(() => {
    setPage(1);
    setExpandedLogId(null);
  }, [selectedUserId, categoryFilter, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setExpandedDeathPenaltyIdx(null);
    }
  }, [isOpen]);

  // --- Fetch Member's Non-Zero HP Timeline (Tab 1) ---
  const fetchMemberHpTimeline = useCallback(async () => {
    if (!isOpen || !selectedUserId) return;

    setIsLogsLoading(true);
    setLogsError(null);

    try {
      const activeOrgId = getActiveOrgIdSync();
      const { data, error } = await supabase
        .from('game_logs')
        .select(
          'id, user_id, action_type, hp_change, xp_change, jp_change, description, created_at, related_id'
        )
        .eq('org_id', activeOrgId)
        .eq('user_id', selectedUserId)
        .neq('hp_change', 0)
        .order('created_at', { ascending: true })
        .limit(2000);

      if (error) throw error;
      setRawMemberHpLogs(data || []);
    } catch (err: any) {
      console.error('[useMemberHpAuditData] Failed to load member HP ledger:', err);
      setLogsError(err?.message || 'ไม่สามารถดึงประวัติธุรกรรม HP ได้');
    } finally {
      setIsLogsLoading(false);
    }
  }, [isOpen, selectedUserId]);

  // --- Fetch Death Snapshots (Tab 2) ---
  const fetchMemberDeathLogs = useCallback(async () => {
    if (!isOpen || !selectedUserId) return;

    setIsDeathLoading(true);
    try {
      const activeOrgId = getActiveOrgIdSync();
      let { data, error } = await supabase
        .from('hp_death_logs')
        .select('*')
        .eq('org_id', activeOrgId)
        .eq('user_id', selectedUserId)
        .order('death_number', { ascending: false })
        .order('created_at', { ascending: false });

      // Auto-heal if member has death_count > 0 from pg_cron but missing snapshot
      const { data: profileData } = await supabase
        .from('profiles')
        .select('death_count, level, xp, available_points, hp')
        .eq('id', selectedUserId)
        .maybeSingle();

      const actualDeathCount = Number(profileData?.death_count || 0);
      const latestLog = data && data.length > 0 ? data[0] : null;
      const latestPenaltiesCount =
        latestLog?.snapshot_data?.recentPenalties?.filter((p: any) => p.hpChange < 0)?.length || 0;

      if (
        actualDeathCount > 0 &&
        (!data || data.length < actualDeathCount || latestPenaltiesCount === 0)
      ) {
        await handleDeathSequence(
          selectedUserId,
          actualDeathCount,
          {
            level: profileData?.level ?? 1,
            xp: profileData?.xp ?? 0,
            availablePoints: profileData?.available_points ?? 0,
            hp: profileData?.hp ?? 0
          },
          activeOrgId
        );

        const refreshed = await supabase
          .from('hp_death_logs')
          .select('*')
          .eq('org_id', activeOrgId)
          .eq('user_id', selectedUserId)
          .order('death_number', { ascending: false })
          .order('created_at', { ascending: false });

        data = refreshed.data;
        error = refreshed.error;
      }

      if (!error && data) {
        const mapped: HPDeathLog[] = data.map((d: any) => ({
          id: d.id,
          userId: d.user_id,
          deathNumber: d.death_number,
          snapshotData: d.snapshot_data,
          createdAt: new Date(d.created_at)
        }));
        setDeathLogs(mapped);
        setSelectedDeathLog(mapped.length > 0 ? mapped[0] : null);
      } else {
        setDeathLogs([]);
        setSelectedDeathLog(null);
      }
    } catch (err) {
      console.error('[useMemberHpAuditData] Failed to load hp_death_logs:', err);
      setDeathLogs([]);
      setSelectedDeathLog(null);
    } finally {
      setIsDeathLoading(false);
    }
  }, [isOpen, selectedUserId]);

  useEffect(() => {
    if (!isOpen || !selectedUserId) return;
    if (activeTab === 'HP_LOGS') {
      fetchMemberHpTimeline();
    } else {
      fetchMemberDeathLogs();
    }
  }, [isOpen, selectedUserId, activeTab, fetchMemberHpTimeline, fetchMemberDeathLogs]);

  // Listen to workspace switches
  useEffect(() => {
    const handleWorkspaceSwitch = () => {
      if (!isOpen) return;
      setPage(1);
      fetchMemberHpTimeline();
      fetchMemberDeathLogs();
    };
    window.addEventListener('org-workspace-switched', handleWorkspaceSwitch);
    return () => window.removeEventListener('org-workspace-switched', handleWorkspaceSwitch);
  }, [isOpen, fetchMemberHpTimeline, fetchMemberDeathLogs]);

  // Compute Statement-Style Running Balance & Cumulative Frequency Breakdown
  const {
    fullLedgerDesc,
    frequencySummaries,
    totalDeductCount,
    totalRawHpLost,
    totalRawHpHealed,
    totalCappedOverHeal
  } = useMemo(
    () => computeHpRunningLedger(rawMemberHpLogs, selectedMember?.maxHp || 100),
    [rawMemberHpLogs, selectedMember?.maxHp]
  );

  // Filter enriched ledger rows by categoryFilter while keeping their true Running HP Balance
  const filteredLedgerRows = useMemo(() => {
    switch (categoryFilter) {
      case 'DEDUCT_ONLY':
        return fullLedgerDesc.filter((r) => r.hpChange < 0);
      case 'HEAL_ONLY':
        return fullLedgerDesc.filter((r) => r.hpChange > 0);
      case 'TASK':
        return fullLedgerDesc.filter((r) => r.bucketKey === 'TASK');
      case 'ATTENDANCE':
        return fullLedgerDesc.filter((r) => r.bucketKey === 'ATTENDANCE');
      case 'DUTY':
        return fullLedgerDesc.filter((r) => r.bucketKey === 'DUTY');
      case 'ADMIN':
        return fullLedgerDesc.filter((r) => r.bucketKey === 'ADMIN');
      case 'ALL':
      default:
        return fullLedgerDesc;
    }
  }, [fullLedgerDesc, categoryFilter]);

  const totalCount = filteredLedgerRows.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const paginatedRows = useMemo(() => {
    const startIdx = (page - 1) * PAGE_SIZE;
    return filteredLedgerRows.slice(startIdx, startIdx + PAGE_SIZE);
  }, [filteredLedgerRows, page]);

  const rangeStart = totalCount === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(totalCount, page * PAGE_SIZE);

  // Chronological cumulative penalties for selected Death Snapshot
  const deathSnapshotPenalties: EnrichedDeathSnapshotPenalty[] = useMemo(() => {
    if (!selectedDeathLog) return [];
    const raw = [
      ...(selectedDeathLog.snapshotData?.recentPenalties?.filter((p: any) => p.hpChange < 0) ?? [])
    ].sort(
      (a: any, b: any) =>
        new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
    );

    let cumulative = 0;
    return raw.map((p: any) => {
      cumulative += Number(p.hpChange || 0);
      return {
        ...p,
        cumulative
      };
    });
  }, [selectedDeathLog]);

  return {
    // Tab 1: HP Running Ledger
    page,
    setPage,
    totalCount,
    totalPages,
    rangeStart,
    rangeEnd,
    paginatedRows,
    fullLedgerCount: fullLedgerDesc.length,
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

    // Tab 2: Death Snapshots
    deathLogs,
    selectedDeathLog,
    setSelectedDeathLog,
    isDeathLoading,
    expandedDeathPenaltyIdx,
    setExpandedDeathPenaltyIdx,
    deathSnapshotPenalties
  };
};
