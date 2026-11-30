import {
  Clock,
  CalendarX,
  ClipboardX,
  ShieldAlert,
  HeartCrack,
  HeartPulse
} from 'lucide-react';
import {
  PenaltyCategoryFilter,
  FrequencyBucketKey,
  EnrichedHpLedgerRow,
  CategoryFrequencySummary,
  ComputedHpLedgerResult
} from './hpAuditTypes';

export const PAGE_SIZE = 20;

const TASK_ACTIONS = new Set(['TASK_LATE']);
const ATTENDANCE_ACTIONS = new Set([
  'ATTENDANCE_LATE',
  'ATTENDANCE_ABSENT',
  'ATTENDANCE_FORGOT_CHECKOUT',
  'ATTENDANCE_EARLY_LEAVE',
  'ATTENDANCE_NO_LOCATION',
  'ATTENDANCE_UNAUTHORIZED_WFH',
  'ATTENDANCE_UNAUTHORIZED_ONSITE'
]);
const DUTY_ACTIONS = new Set(['DUTY_MISSED', 'DUTY_LATE_SUBMIT']);

export const resolveFrequencyBucket = (
  actionType: string,
  hpChange: number
): FrequencyBucketKey => {
  if (hpChange > 0) return 'HEAL';
  if (TASK_ACTIONS.has(actionType)) return 'TASK';
  if (ATTENDANCE_ACTIONS.has(actionType)) return 'ATTENDANCE';
  if (DUTY_ACTIONS.has(actionType)) return 'DUTY';
  return 'ADMIN';
};

export const CATEGORY_FILTERS: {
  key: PenaltyCategoryFilter;
  label: string;
}[] = [
  { key: 'ALL', label: 'ทุกธุรกรรม HP (±HP)' },
  { key: 'DEDUCT_ONLY', label: 'เฉพาะโดนหัก (-HP)' },
  { key: 'HEAL_ONLY', label: 'ฟื้นฟู / ได้คืน (+HP)' },
  { key: 'TASK', label: 'งานส่งล่าช้า' },
  { key: 'ATTENDANCE', label: 'ขาด / สาย / ตอกบัตร' },
  { key: 'DUTY', label: 'เพิกเฉยเวร' },
  { key: 'ADMIN', label: 'GM / โทษอื่น' }
];

export const getActionTypeMeta = (actionType: string, hpChange: number) => {
  if (hpChange > 0) {
    switch (actionType) {
      case 'ITEM_USE':
        return {
          label: 'ใช้ไอเทมฟื้นฟู HP',
          colorText: 'text-emerald-700',
          Icon: HeartPulse
        };
      case 'TIME_WARP_REFUND':
        return {
          label: 'ย้อนเวลาคืนค่า HP',
          colorText: 'text-emerald-700',
          Icon: HeartPulse
        };
      case 'ATTENDANCE_CORRECTION_REFUND':
      case 'ATTENDANCE_ABSENT_REFUND':
        return {
          label: 'คืน HP (แก้เวลาทำงาน)',
          colorText: 'text-emerald-700',
          Icon: HeartPulse
        };
      case 'MANUAL_ADJUST':
        return {
          label: 'GM เพิ่มค่า HP',
          colorText: 'text-emerald-700',
          Icon: HeartPulse
        };
      default:
        return {
          label: 'ฟื้นฟู / ได้คืน HP',
          colorText: 'text-emerald-700',
          Icon: HeartPulse
        };
    }
  }

  switch (actionType) {
    case 'TASK_LATE':
      return {
        label: 'ส่งงานล่าช้า',
        colorText: 'text-amber-700',
        Icon: Clock
      };
    case 'ATTENDANCE_ABSENT':
      return {
        label: 'ขาดงาน',
        colorText: 'text-rose-700',
        Icon: CalendarX
      };
    case 'ATTENDANCE_LATE':
      return {
        label: 'มาสาย',
        colorText: 'text-orange-700',
        Icon: Clock
      };
    case 'ATTENDANCE_FORGOT_CHECKOUT':
      return {
        label: 'ลืมตอกบัตรออก',
        colorText: 'text-orange-700',
        Icon: CalendarX
      };
    case 'ATTENDANCE_EARLY_LEAVE':
      return {
        label: 'กลับก่อนเวลา',
        colorText: 'text-orange-700',
        Icon: Clock
      };
    case 'DUTY_MISSED':
      return {
        label: 'เพิกเฉยเวร',
        colorText: 'text-purple-700',
        Icon: ClipboardX
      };
    case 'DUTY_LATE_SUBMIT':
      return {
        label: 'ส่งเวรล่าช้า',
        colorText: 'text-purple-700',
        Icon: ClipboardX
      };
    case 'MANUAL_ADJUST':
      return {
        label: 'GM ปรับลดสถานะ',
        colorText: 'text-indigo-700',
        Icon: ShieldAlert
      };
    case 'TRIBUNAL_PENALTY':
      return {
        label: 'บทลงโทษศาลเตี้ย',
        colorText: 'text-rose-700',
        Icon: ShieldAlert
      };
    default:
      return {
        label: actionType || 'โดนหัก HP',
        colorText: 'text-slate-700',
        Icon: HeartCrack
      };
  }
};

/**
 * Pure domain calculator: simulates the game engine's chronological HP progression
 * (Upper ceiling at maxHp, no lower floor at 0 so negative Overkill HP is preserved)
 * and computes per-category & per-action cumulative occurrence frequencies.
 */
export const computeHpRunningLedger = (
  rawMemberHpLogs: any[],
  maxHp: number = 100
): ComputedHpLedgerResult => {
  let runningHp = maxHp;

  const bucketCounts: Record<FrequencyBucketKey, number> = {
    TASK: 0,
    ATTENDANCE: 0,
    DUTY: 0,
    ADMIN: 0,
    HEAL: 0
  };
  const bucketHpSums: Record<FrequencyBucketKey, number> = {
    TASK: 0,
    ATTENDANCE: 0,
    DUTY: 0,
    ADMIN: 0,
    HEAL: 0
  };
  const actionCounts: Record<string, number> = {};

  let rawLost = 0;
  let rawHealed = 0;
  let cappedOverHealSum = 0;
  let deductEvents = 0;

  const chronologicalRows: EnrichedHpLedgerRow[] = rawMemberHpLogs.map(
    (row: any, idx: number) => {
      const hpChange = Number(row.hp_change || 0);
      const actionType = String(row.action_type || '');
      const bucketKey = resolveFrequencyBucket(actionType, hpChange);

      bucketCounts[bucketKey] += 1;
      bucketHpSums[bucketKey] += hpChange;
      actionCounts[actionType] = (actionCounts[actionType] || 0) + 1;

      if (hpChange < 0) {
        rawLost += hpChange;
        deductEvents += 1;
      } else if (hpChange > 0) {
        rawHealed += hpChange;
      }

      const hpBefore = runningHp;
      const uncappedNext = hpBefore + hpChange;
      // Upper ceiling at maxHp only; negative values (< 0) are never floored
      const hpAfter = Math.min(maxHp, uncappedNext);
      const cappedOverHeal = uncappedNext > maxHp ? uncappedNext - maxHp : 0;
      const effectiveHpDelta = hpAfter - hpBefore;

      cappedOverHealSum += cappedOverHeal;
      runningHp = hpAfter;

      return {
        id: row.id,
        userId: row.user_id,
        actionType,
        hpChange,
        xpChange: Number(row.xp_change || 0),
        jpChange: Number(row.jp_change || 0),
        description: row.description || actionType,
        createdAt: new Date(row.created_at),
        relatedId: row.related_id,
        ledgerSeq: idx + 1,
        bucketKey,
        bucketOccurrenceSeq: bucketCounts[bucketKey],
        actionOccurrenceSeq: actionCounts[actionType],
        hpBefore,
        hpAfter,
        effectiveHpDelta,
        cappedOverHeal,
        isOverkill: hpAfter < 0
      };
    }
  );

  const frequencySummaries: CategoryFrequencySummary[] = [
    {
      key: 'TASK',
      filterKey: 'TASK',
      label: 'งานส่งล่าช้า',
      count: bucketCounts.TASK,
      totalHpDelta: bucketHpSums.TASK,
      accentText: 'text-amber-700',
      activeBg: 'bg-amber-600 text-white border-amber-600'
    },
    {
      key: 'ATTENDANCE',
      filterKey: 'ATTENDANCE',
      label: 'ขาด / สาย / ตอกบัตร',
      count: bucketCounts.ATTENDANCE,
      totalHpDelta: bucketHpSums.ATTENDANCE,
      accentText: 'text-rose-700',
      activeBg: 'bg-rose-600 text-white border-rose-600'
    },
    {
      key: 'DUTY',
      filterKey: 'DUTY',
      label: 'เพิกเฉยเวร',
      count: bucketCounts.DUTY,
      totalHpDelta: bucketHpSums.DUTY,
      accentText: 'text-purple-700',
      activeBg: 'bg-purple-600 text-white border-purple-600'
    },
    {
      key: 'ADMIN',
      filterKey: 'ADMIN',
      label: 'GM / ศาลเตี้ย',
      count: bucketCounts.ADMIN,
      totalHpDelta: bucketHpSums.ADMIN,
      accentText: 'text-indigo-700',
      activeBg: 'bg-indigo-600 text-white border-indigo-600'
    },
    {
      key: 'HEAL',
      filterKey: 'HEAL_ONLY',
      label: 'ฟื้นฟู / ได้คืน (+HP)',
      count: bucketCounts.HEAL,
      totalHpDelta: bucketHpSums.HEAL,
      accentText: 'text-emerald-700',
      activeBg: 'bg-emerald-600 text-white border-emerald-600'
    }
  ];

  return {
    fullLedgerDesc: [...chronologicalRows].reverse(),
    frequencySummaries,
    totalDeductCount: deductEvents,
    totalRawHpLost: rawLost,
    totalRawHpHealed: rawHealed,
    totalCappedOverHeal: cappedOverHealSum
  };
};
