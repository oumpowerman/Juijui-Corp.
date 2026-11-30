import { User } from '../../../../types';

export type PenaltyCategoryFilter =
  | 'ALL'
  | 'DEDUCT_ONLY'
  | 'HEAL_ONLY'
  | 'TASK'
  | 'ATTENDANCE'
  | 'DUTY'
  | 'ADMIN';

export type AuditTabMode = 'HP_LOGS' | 'DEATH_SNAPSHOTS';
export type MemberSortMode = 'RISK' | 'NAME';
export type FrequencyBucketKey = 'TASK' | 'ATTENDANCE' | 'DUTY' | 'ADMIN' | 'HEAL';

export interface TeamHpPenaltyAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: User[];
  initialUserId?: string | null;
}

export interface EnrichedHpLedgerRow {
  id: string;
  userId: string;
  actionType: string;
  hpChange: number;
  xpChange: number;
  jpChange: number;
  description: string;
  createdAt: Date;
  relatedId?: string | null;
  // Computed Ledger & Cumulative Frequency Fields
  ledgerSeq: number; // ลำดับธุรกรรม HP ที่ #1, #2, ...
  bucketKey: FrequencyBucketKey;
  bucketOccurrenceSeq: number; // ความถี่สะสมของหมวดนี้ ณ ตอนที่เกิดเหตุ (เช่น งานเลท ครั้งที่ 5)
  actionOccurrenceSeq: number; // ความถี่สะสมของ action_type นี้ ณ ตอนที่เกิดเหตุ
  hpBefore: number;
  hpAfter: number; // เลือดคงเหลือสะสมหลังเกิดรายการนี้ (ติดลบได้, ตันเพดานบนที่ maxHp)
  effectiveHpDelta: number; // ค่า HP ที่เปลี่ยนจริงหลังหักส่วนเกินเพดาน Max HP
  cappedOverHeal: number; // จำนวน HP ที่ล้นเพดาน 100 (ถ้ามี)
  isOverkill: boolean; // เลือดคงเหลือติดลบ (< 0)
}

export interface CategoryFrequencySummary {
  key: FrequencyBucketKey;
  filterKey: PenaltyCategoryFilter;
  label: string;
  count: number;
  totalHpDelta: number;
  accentText: string;
  activeBg: string;
}

export interface ComputedHpLedgerResult {
  fullLedgerDesc: EnrichedHpLedgerRow[];
  frequencySummaries: CategoryFrequencySummary[];
  totalDeductCount: number;
  totalRawHpLost: number;
  totalRawHpHealed: number;
  totalCappedOverHeal: number;
}

export interface EnrichedDeathSnapshotPenalty {
  id?: string;
  actionType?: string;
  hpChange: number;
  description: string;
  createdAt?: string | Date;
  cumulative: number;
}
