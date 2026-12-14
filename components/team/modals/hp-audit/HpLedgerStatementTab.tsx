import React from 'react';
import {
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Flame,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { format } from 'date-fns';
import { th } from 'date-fns/locale';
import { EnrichedHpLedgerRow } from './hpAuditTypes';
import { PAGE_SIZE, getActionTypeMeta } from './hpAuditUtils';

interface HpLedgerStatementTabProps {
  memberName: string;
  isLogsLoading: boolean;
  logsError: string | null;
  onRetry: () => void;
  paginatedRows: EnrichedHpLedgerRow[];
  expandedLogId: string | null;
  onToggleExpandLog: (logId: string) => void;
  page: number;
  totalPages: number;
  totalCount: number;
  rangeStart: number;
  rangeEnd: number;
  onPageChange: (nextPage: number) => void;
}

const HpLedgerStatementTab: React.FC<HpLedgerStatementTabProps> = ({
  memberName,
  isLogsLoading,
  logsError,
  onRetry,
  paginatedRows,
  expandedLogId,
  onToggleExpandLog,
  page,
  totalPages,
  totalCount,
  rangeStart,
  rangeEnd,
  onPageChange
}) => {
  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Scrollable Statement Table Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4">
        {isLogsLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-14 rounded-2xl bg-slate-100 animate-pulse border border-slate-200/60"
              />
            ))}
          </div>
        ) : logsError ? (
          <div className="py-16 flex flex-col items-center justify-center text-center">
            <AlertTriangle className="w-10 h-10 text-rose-500 mb-3" />
            <p className="text-sm font-bold text-slate-800">{logsError}</p>
            <button
              onClick={onRetry}
              className="mt-3 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>ลองดึงข้อมูลใหม่</span>
            </button>
          </div>
        ) : paginatedRows.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center text-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200/60 flex items-center justify-center mb-3">
              <CheckCircle2 className="w-7 h-7 text-emerald-500" />
            </div>
            <p className="text-sm sm:text-base font-bold text-slate-800">
              ไม่พบรายการเปลี่ยนแปลง HP ในหมวดหมู่นี้
            </p>
            <p className="text-xs text-slate-500 font-normal mt-1">
              {memberName} ยังไม่มีธุรกรรมค่าพลังชีวิตตามตัวกรองที่เลือก
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {/* Statement Table Column Header */}
            <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-4 py-2 text-xs font-normal text-slate-400 border-b border-slate-200/80">
              <span className="col-span-2">ลำดับ / วัน-เวลา</span>
              <span className="col-span-3">ประเภท & ความถี่สะสม</span>
              <span className="col-span-4">สาเหตุ / รายละเอียด</span>
              <span className="col-span-1 text-right">±HP</span>
              <span className="col-span-2 text-right">คงเหลือสะสม</span>
            </div>

            {paginatedRows.map((log) => {
              const meta = getActionTypeMeta(log.actionType, log.hpChange);
              const IconComp = meta.Icon;
              const isExpanded = expandedLogId === log.id;
              const isHeal = log.hpChange > 0;

              return (
                <div
                  key={log.id}
                  onClick={() => onToggleExpandLog(log.id)}
                  className={`rounded-2xl border transition-colors cursor-pointer px-4 py-3 ${
                    log.isOverkill
                      ? 'border-rose-200 bg-rose-50/30 hover:bg-rose-50/50'
                      : 'border-slate-200/80 bg-white hover:bg-slate-50/70'
                  }`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-center">
                    {/* #Seq & Timestamp (col-span-2) */}
                    <div className="sm:col-span-2 flex items-center justify-between sm:justify-start gap-2">
                      <div className="flex items-center gap-1.5 tabular-nums">
                        <span className="text-xs font-normal text-slate-400">
                          #{log.ledgerSeq}
                        </span>
                        <span className="text-xs font-normal text-slate-600">
                          {format(log.createdAt, 'dd MMM yy · HH:mm', {
                            locale: th
                          })}
                        </span>
                      </div>

                      {/* Mobile Compact Delta & Running Balance */}
                      <div className="sm:hidden flex items-center gap-2 tabular-nums">
                        <span
                          className={`text-xs font-bold ${
                            isHeal ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isHeal ? `+${log.hpChange}` : log.hpChange} HP
                        </span>
                        <span className="text-slate-300">→</span>
                        <span
                          className={`text-xs font-bold ${
                            log.hpAfter < 0
                              ? 'text-rose-600'
                              : log.hpAfter === 0
                              ? 'text-rose-600'
                              : 'text-slate-900'
                          }`}
                        >
                          เหลือ {log.hpAfter} HP
                        </span>
                      </div>
                    </div>

                    {/* Action Type + Cumulative Frequency Occurrence Number (col-span-3) */}
                    <div className="sm:col-span-3 flex items-center gap-1.5 min-w-0">
                      <IconComp className={`w-3.5 h-3.5 shrink-0 ${meta.colorText}`} />
                      <span className={`text-xs font-bold truncate ${meta.colorText}`}>
                        {meta.label}
                      </span>
                      <span className="text-xs font-normal text-slate-400 tabular-nums shrink-0">
                        · ครั้งที่ {log.actionOccurrenceSeq}
                      </span>
                    </div>

                    {/* Description & Capped / Overkill Notes (col-span-4) */}
                    <div className="sm:col-span-4 min-w-0">
                      <p
                        className={`text-xs sm:text-sm font-normal text-slate-700 ${
                          isExpanded ? 'whitespace-normal break-words' : 'truncate'
                        }`}
                      >
                        {log.description}
                      </p>

                      {(log.cappedOverHeal > 0 || log.isOverkill || isExpanded) && (
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-normal tabular-nums">
                          {log.cappedOverHeal > 0 && (
                            <span className="text-amber-600">
                              ตันเพดาน Max HP (เพิ่มจริง +{log.effectiveHpDelta} HP)
                            </span>
                          )}
                          {log.isOverkill && (
                            <span className="text-rose-600 flex items-center gap-1">
                              <Flame className="w-3 h-3 shrink-0" />
                              เลือดติดลบสะสม ({log.hpBefore} → {log.hpAfter} HP)
                            </span>
                          )}
                          {isExpanded && (
                            <>
                              <span className="text-slate-500">
                                ก่อนหน้า: {log.hpBefore} HP → หลังเกิดเหตุ: {log.hpAfter} HP
                              </span>
                              {log.jpChange !== 0 && (
                                <span className="text-amber-600">
                                  · เหรียญ{' '}
                                  {log.jpChange > 0 ? `+${log.jpChange}` : log.jpChange} JP
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {/* ±HP Delta (Desktop, col-span-1) */}
                    <div className="hidden sm:flex sm:col-span-1 justify-end items-center">
                      <span
                        className={`text-xs sm:text-sm font-bold tabular-nums ${
                          isHeal ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {isHeal ? `+${log.hpChange}` : log.hpChange}
                      </span>
                    </div>

                    {/* Running HP Balance (Desktop, col-span-2) */}
                    <div className="hidden sm:flex sm:col-span-2 justify-end items-center gap-1.5 tabular-nums">
                      <span className="text-xs font-normal text-slate-400">
                        {log.hpBefore} →
                      </span>
                      <span
                        className={`text-xs sm:text-sm font-bold ${
                          log.hpAfter < 0
                            ? 'text-rose-600'
                            : log.hpAfter === 0
                            ? 'text-rose-600'
                            : 'text-slate-900'
                        }`}
                      >
                        {log.hpAfter} HP
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. STICKY PAGINATION FOOTER FOR TAB 1 */}
      <div className="flex-shrink-0 px-4 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <span className="text-xs font-normal text-slate-500 tabular-nums">
          {totalCount > 0
            ? `แสดงรายการที่ ${rangeStart}–${rangeEnd} จากทั้งหมด ${totalCount} รายการ (หน้าละ ${PAGE_SIZE} รายการ)`
            : 'ไม่มีรายการที่จะแสดง'}
        </span>

        <div className="flex items-center justify-end gap-1.5">
          <button
            onClick={() => onPageChange(Math.max(1, page - 1))}
            disabled={page <= 1 || isLogsLoading}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-normal text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none min-h-[36px] flex items-center gap-1 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>ก่อนหน้า</span>
          </button>

          <span className="px-3 py-1.5 text-xs font-bold text-slate-800 tabular-nums">
            หน้า {page} / {totalPages}
          </span>

          <button
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            disabled={page >= totalPages || isLogsLoading}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-normal text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none min-h-[36px] flex items-center gap-1 transition-colors"
          >
            <span>ถัดไป</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default HpLedgerStatementTab;
