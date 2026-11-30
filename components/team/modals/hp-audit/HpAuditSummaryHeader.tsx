import React from 'react';
import { HeartCrack, Skull } from 'lucide-react';
import { User } from '../../../../types';
import {
  AuditTabMode,
  PenaltyCategoryFilter,
  CategoryFrequencySummary
} from './hpAuditTypes';
import { CATEGORY_FILTERS } from './hpAuditUtils';

interface HpAuditSummaryHeaderProps {
  selectedMember: User;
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

const HpAuditSummaryHeader: React.FC<HpAuditSummaryHeaderProps> = ({
  selectedMember,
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
            className="w-11 h-11 rounded-2xl object-cover border border-slate-200 shadow-xs shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {selectedMember.name}
              </h3>
              <span className="text-xs text-slate-500 font-semibold">
                · {selectedMember.position || 'Member'}
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-slate-600 font-semibold mt-0.5 tabular-nums flex-wrap">
              <span>
                HP ปัจจุบัน:{' '}
                <strong
                  className={
                    currentHp < 0
                      ? 'text-rose-700'
                      : currentHp <= 25
                      ? 'text-rose-600'
                      : 'text-emerald-600'
                  }
                >
                  {currentHp}/{maxHp}
                </strong>
                {currentHp < 0 && (
                  <span className="ml-1 text-rose-700 font-bold">(ติดลบ Overkill)</span>
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                โดนหักสะสม:{' '}
                <strong className="text-slate-900">
                  {totalDeductCount} ครั้ง ({totalRawHpLost} HP)
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                ตายสะสม:{' '}
                <strong className="text-rose-600">
                  {selectedMember.deathCount || 0} ครั้ง
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Segmented Mode Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl self-start sm:self-center shrink-0">
          <button
            onClick={() => onTabChange('HP_LOGS')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'HP_LOGS'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <HeartCrack className="w-3.5 h-3.5 text-rose-500" />
            <span>สมุดเดินบัญชี HP ({fullLedgerCount})</span>
          </button>
          <button
            onClick={() => onTabChange('DEATH_SNAPSHOTS')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'DEATH_SNAPSHOTS'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Skull className="w-3.5 h-3.5 text-rose-600" />
            <span>
              ประวัติการตาย ({selectedMember.deathCount || deathLogsCount || 0})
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
                  className={`p-2.5 rounded-2xl border text-left transition-all flex flex-col justify-between ${
                    isSelectedFilter
                      ? `${bucket.activeBg} shadow-xs`
                      : 'bg-white border-slate-200/90 hover:border-slate-300'
                  }`}
                  title="คลิกเพื่อกรองดูเฉพาะหมวดนี้"
                >
                  <span
                    className={`text-[11px] font-bold truncate ${
                      isSelectedFilter ? 'text-white' : 'text-slate-600'
                    }`}
                  >
                    {bucket.label}
                  </span>
                  <div className="flex items-baseline justify-between gap-1 mt-1 tabular-nums">
                    <span
                      className={`text-xs sm:text-sm font-bold ${
                        isSelectedFilter ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {bucket.count} ครั้ง
                    </span>
                    <span
                      className={`text-xs font-bold ${
                        isSelectedFilter
                          ? 'text-white/90'
                          : bucket.totalHpDelta === 0
                          ? 'text-slate-400'
                          : isHealBucket
                          ? 'text-emerald-600'
                          : bucket.accentText
                      }`}
                    >
                      {bucket.totalHpDelta > 0
                        ? `+${bucket.totalHpDelta}`
                        : bucket.totalHpDelta}{' '}
                      HP
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Filter Pills & HP Equation Summary Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {CATEGORY_FILTERS.map((cat) => {
                const isActive = categoryFilter === cat.key;
                return (
                  <button
                    key={cat.key}
                    onClick={() => onCategoryFilterChange(cat.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 border ${
                      isActive
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Full HP Ledger Reconciliation Formula */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] sm:text-xs font-semibold text-slate-600 tabular-nums shrink-0">
              <span>
                ตั้งต้น{' '}
                <strong className="text-slate-900 font-bold">{maxHp}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                หักรวม{' '}
                <strong className="text-rose-600 font-bold">{totalRawHpLost}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                ฟื้นฟู{' '}
                <strong className="text-emerald-600 font-bold">
                  +{totalRawHpHealed}
                </strong>
              </span>
              {totalCappedOverHeal > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span title="จำนวน HP ที่ฟื้นฟูเกินเพดาน Max HP 100">
                    ตัดเพดาน{' '}
                    <strong className="text-amber-600 font-bold">
                      -{totalCappedOverHeal}
                    </strong>
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                คงเหลือจริง{' '}
                <strong
                  className={`font-bold ${
                    currentHp < 0 ? 'text-rose-700' : 'text-indigo-600'
                  }`}
                >
                  {currentHp} HP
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
