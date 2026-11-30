import React from 'react';
import { HeartCrack, Skull, Users } from 'lucide-react';
import { User } from '../../../../types';
import {
  AuditTabMode,
  PenaltyCategoryFilter,
  CategoryFrequencySummary
} from './hpAuditTypes';
import AnimatedCounter from './AnimatedCounter';

interface HpAuditSummaryHeaderProps {
  selectedMember: User;
  isSidebarCollapsed: boolean;
  onExpandSidebar: () => void;
  activeTab: AuditTabMode;
  onTabChange: (tab: AuditTabMode) => void;
  categoryFilter: PenaltyCategoryFilter;
  onCategoryFilterChange: (filter: PenaltyCategoryFilter) => void;
  fullLedgerCount: number;
  deathLogsCount: number;
  frequencySummaries: CategoryFrequencySummary[];
  totalDeductCount: number;
  totalRawHpLost: number;
  totalRawHpHealed: number;
  totalCappedOverHeal: number;
}

const PRIMARY_VIEW_FILTERS: {
  key: PenaltyCategoryFilter;
  label: string;
}[] = [
  { key: 'ALL', label: 'ทุกธุรกรรม (±HP)' },
  { key: 'DEDUCT_ONLY', label: 'เฉพาะโดนหัก (-HP)' },
  { key: 'HEAL_ONLY', label: 'เฉพาะฟื้นฟู (+HP)' }
];

const HpAuditSummaryHeader: React.FC<HpAuditSummaryHeaderProps> = ({
  selectedMember,
  isSidebarCollapsed,
  onExpandSidebar,
  activeTab,
  onTabChange,
  categoryFilter,
  onCategoryFilterChange,
  fullLedgerCount,
  deathLogsCount,
  frequencySummaries,
  totalDeductCount,
  totalRawHpLost,
  totalRawHpHealed,
  totalCappedOverHeal
}) => {
  const currentHp = selectedMember.hp ?? 100;
  const maxHp = selectedMember.maxHp || 100;
  const memberKey = selectedMember.id;
  const totalDeaths = selectedMember.deathCount || deathLogsCount || 0;

  return (
    <div className="flex-shrink-0 px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50/40 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Selected Member Identity */}
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={
              selectedMember.avatarUrl ||
              `https://ui-avatars.com/api/?name=${encodeURIComponent(
                selectedMember.name || 'U'
              )}&background=6366f1&color=fff`
            }
            alt={selectedMember.name}
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-2xl object-cover border border-slate-200 shadow-2xs shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {selectedMember.name}
              </h3>
              <span className="text-xs text-slate-500 font-normal">
                · {selectedMember.position || 'Member'}
              </span>

              {isSidebarCollapsed && (
                <button
                  onClick={onExpandSidebar}
                  className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 text-xs font-normal text-slate-600 hover:text-indigo-600 transition-colors shadow-2xs"
                  title="เปิดแถบรายชื่อเพื่อเปลี่ยนสมาชิก"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>เปลี่ยนคน</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 text-xs text-slate-500 font-normal mt-0.5 tabular-nums flex-wrap">
              <span>
                HP ปัจจุบัน:{' '}
                <strong
                  className={`font-bold ${
                    currentHp < 0
                      ? 'text-rose-600'
                      : currentHp <= 25
                      ? 'text-rose-600'
                      : 'text-emerald-600'
                  }`}
                >
                  <AnimatedCounter
                    value={currentHp}
                    triggerKey={memberKey}
                    suffix={`/${maxHp}`}
                  />
                </strong>
                {currentHp < 0 && (
                  <span className="ml-1 text-rose-600 font-normal">
                    (ติดลบ Overkill)
                  </span>
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                โดนหักสะสม:{' '}
                <strong className="text-slate-800 font-bold">
                  <AnimatedCounter
                    value={totalDeductCount}
                    triggerKey={memberKey}
                    suffix=" ครั้ง"
                  />
                </strong>{' '}
                <span className="text-rose-600 font-normal">
                  (
                  <AnimatedCounter
                    value={totalRawHpLost}
                    triggerKey={memberKey}
                    suffix=" HP"
                  />
                  )
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                ตายสะสม:{' '}
                <strong className="text-rose-600 font-bold">
                  <AnimatedCounter
                    value={selectedMember.deathCount || 0}
                    triggerKey={memberKey}
                    suffix=" ครั้ง"
                  />
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Segmented Mode Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl self-start sm:self-center shrink-0">
          <button
            onClick={() => onTabChange('HP_LOGS')}
            className={`px-3.5 py-2 rounded-lg text-xs transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'HP_LOGS'
                ? 'bg-white text-slate-900 font-bold shadow-2xs'
                : 'text-slate-600 font-normal hover:text-slate-900'
            }`}
          >
            <HeartCrack className="w-3.5 h-3.5 text-rose-500" />
            <span>
              สมุดเดินบัญชี HP (
              <AnimatedCounter value={fullLedgerCount} triggerKey={memberKey} />)
            </span>
          </button>
          <button
            onClick={() => onTabChange('DEATH_SNAPSHOTS')}
            className={`px-3.5 py-2 rounded-lg text-xs transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'DEATH_SNAPSHOTS'
                ? 'bg-white text-slate-900 font-bold shadow-2xs'
                : 'text-slate-600 font-normal hover:text-slate-900'
            }`}
          >
            <Skull className="w-3.5 h-3.5 text-rose-600" />
            <span>
              ประวัติการตาย (
              <AnimatedCounter value={totalDeaths} triggerKey={memberKey} />)
            </span>
          </button>
        </div>
      </div>

      {/* Cumulative Frequency Breakdown Cards & Filter Controls (Only on HP_LOGS tab) */}
      {activeTab === 'HP_LOGS' && (
        <div className="space-y-2.5 pt-0.5">
          {/* 5-Bucket Cumulative Frequency Breakdown Cards (Clickable to Filter) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {frequencySummaries.map((bucket) => {
              const isSelectedFilter = categoryFilter === bucket.filterKey;
              const isHealBucket = bucket.key === 'HEAL';
              return (
                <button
                  key={bucket.key}
                  onClick={() =>
                    onCategoryFilterChange(isSelectedFilter ? 'ALL' : bucket.filterKey)
                  }
                  className={`px-3 py-2.5 rounded-2xl border text-left transition-all flex flex-col justify-between ${
                    isSelectedFilter
                      ? `${bucket.activeBg} shadow-xs`
                      : 'bg-white border-slate-200/80 hover:border-slate-300'
                  }`}
                  title="คลิกเพื่อกรองดูเฉพาะหมวดนี้"
                >
                  <span
                    className={`text-[11px] font-normal truncate ${
                      isSelectedFilter ? 'text-white/90' : 'text-slate-500'
                    }`}
                  >
                    {bucket.label}
                  </span>
                  <div className="flex items-baseline justify-between gap-1 mt-1 tabular-nums">
                    <span
                      className={`text-xs sm:text-sm font-bold ${
                        isSelectedFilter ? 'text-white' : 'text-slate-800'
                      }`}
                    >
                      <AnimatedCounter
                        value={bucket.count}
                        triggerKey={memberKey}
                        suffix=" ครั้ง"
                      />
                    </span>
                    <span
                      className={`text-xs font-normal ${
                        isSelectedFilter
                          ? 'text-white/95'
                          : bucket.totalHpDelta === 0
                          ? 'text-slate-400'
                          : isHealBucket
                          ? 'text-emerald-600'
                          : bucket.accentText
                      }`}
                    >
                      <AnimatedCounter
                        value={bucket.totalHpDelta}
                        triggerKey={memberKey}
                        showPlusSign
                        suffix=" HP"
                      />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Primary View Filter Pills & HP Equation Summary Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {PRIMARY_VIEW_FILTERS.map((cat) => {
                const isActive = categoryFilter === cat.key;
                return (
                  <button
                    key={cat.key}
                    onClick={() => onCategoryFilterChange(cat.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs transition-colors whitespace-nowrap shrink-0 border ${
                      isActive
                        ? 'bg-slate-800 text-white border-slate-800 font-bold shadow-2xs'
                        : 'bg-white text-slate-600 border-slate-200 font-normal hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}

              {!PRIMARY_VIEW_FILTERS.some((f) => f.key === categoryFilter) && (
                <button
                  onClick={() => onCategoryFilterChange('ALL')}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-normal text-indigo-600 bg-indigo-50 border border-indigo-200/80 hover:bg-indigo-100/70 transition-colors whitespace-nowrap shrink-0"
                >
                  ล้างตัวกรองหมวดหมู่ ✕
                </button>
              )}
            </div>

            {/* Full HP Ledger Reconciliation Formula */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-normal text-slate-500 tabular-nums shrink-0">
              <span>
                ตั้งต้น{' '}
                <strong className="text-slate-800 font-bold">
                  <AnimatedCounter value={maxHp} triggerKey={memberKey} />
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                หักรวม{' '}
                <strong className="text-rose-600 font-bold">
                  <AnimatedCounter value={totalRawHpLost} triggerKey={memberKey} />
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                ฟื้นฟู{' '}
                <strong className="text-emerald-600 font-bold">
                  <AnimatedCounter
                    value={totalRawHpHealed}
                    triggerKey={memberKey}
                    prefix="+"
                  />
                </strong>
              </span>
              {totalCappedOverHeal > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span title="จำนวน HP ที่ฟื้นฟูเกินเพดาน Max HP 100">
                    ตัดเพดาน{' '}
                    <strong className="text-amber-600 font-bold">
                      <AnimatedCounter
                        value={-totalCappedOverHeal}
                        triggerKey={memberKey}
                      />
                    </strong>
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                คงเหลือจริง{' '}
                <strong
                  className={`font-bold ${
                    currentHp < 0 ? 'text-rose-600' : 'text-indigo-600'
                  }`}
                >
                  <AnimatedCounter
                    value={currentHp}
                    triggerKey={memberKey}
                    suffix=" HP"
                  />
                </strong>
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HpAuditSummaryHeader;
