import React from 'react';
import { Ghost, Skull, AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';
import { th } from 'date-fns/locale';
import { HPDeathLog } from '../../../../types';
import { EnrichedDeathSnapshotPenalty } from './hpAuditTypes';

interface HpDeathSnapshotTabProps {
  isDeathLoading: boolean;
  deathLogs: HPDeathLog[];
  selectedDeathLog: HPDeathLog | null;
  onSelectDeathLog: (log: HPDeathLog) => void;
  deathSnapshotPenalties: EnrichedDeathSnapshotPenalty[];
  expandedDeathPenaltyIdx: number | null;
  onToggleExpandPenalty: (idx: number) => void;
}

const HpDeathSnapshotTab: React.FC<HpDeathSnapshotTabProps> = ({
  isDeathLoading,
  deathLogs,
  selectedDeathLog,
  onSelectDeathLog,
  deathSnapshotPenalties,
  expandedDeathPenaltyIdx,
  onToggleExpandPenalty
}) => {
  return (
    <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4">
      {isDeathLoading ? (
        <div className="py-20 text-center text-xs font-normal text-slate-500">
          กำลังโหลดบันทึกประวัติการตาย...
        </div>
      ) : deathLogs.length === 0 ? (
        <div className="py-20 flex flex-col items-center justify-center text-center">
          <Ghost className="w-12 h-12 text-slate-300 mb-3" />
          <p className="text-sm sm:text-base font-bold text-slate-800">
            สมาชิกคนนี้ยังไม่เคย HP หมด
          </p>
          <p className="text-xs text-slate-500 font-normal mt-1">
            เมื่อใดที่ HP ลดลงจนถึง 0 ระบบจะถ่าย Snapshot งานที่ค้างและแผลทั้งหมดเก็บไว้ที่นี่อัตโนมัติ
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Death Incident Selector Buttons (ครั้งที่ 1, 2, ...) */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {deathLogs.map((dLog) => {
              const isSelected = selectedDeathLog?.id === dLog.id;
              return (
                <button
                  key={dLog.id}
                  onClick={() => onSelectDeathLog(dLog)}
                  className={`px-4 py-2.5 rounded-2xl border text-left transition-all shrink-0 flex items-center gap-2.5 ${
                    isSelected
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-rose-300'
                  }`}
                >
                  <Skull className="w-4 h-4 shrink-0" />
                  <div>
                    <p className="text-xs font-bold leading-none">
                      ตายครั้งที่ {dLog.deathNumber}
                    </p>
                    <p
                      className={`text-[10px] font-normal mt-1 tabular-nums leading-none ${
                        isSelected ? 'text-rose-100' : 'text-slate-400'
                      }`}
                    >
                      {format(dLog.createdAt, 'd MMM yyyy HH:mm', {
                        locale: th
                      })}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {selectedDeathLog && (
            <div className="space-y-5">
              {/* Cumulative Damage Breakdown */}
              <div className="rounded-3xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h4 className="text-sm sm:text-base font-bold text-rose-600">
                    ลำดับเหตุการณ์ที่ทำให้ HP หมด (ครั้งที่ {selectedDeathLog.deathNumber})
                  </h4>
                  <span className="text-xs font-normal text-slate-500 tabular-nums">
                    บันทึกเมื่อ{' '}
                    {format(selectedDeathLog.createdAt, 'dd MMM yyyy HH:mm', {
                      locale: th
                    })}
                  </span>
                </div>

                <div className="grid grid-cols-12 px-3.5 pb-2 border-b border-slate-200 text-xs font-normal text-slate-400">
                  <span className="col-span-8">สาเหตุ</span>
                  <span className="col-span-2 text-right">HP ลด</span>
                  <span className="col-span-2 text-right">สะสม</span>
                </div>

                <div className="space-y-2 mt-2.5">
                  {deathSnapshotPenalties.map((penalty, idx) => {
                    const isFinal = idx === deathSnapshotPenalties.length - 1;
                    const isExpanded = expandedDeathPenaltyIdx === idx;
                    return (
                      <div
                        key={idx}
                        onClick={() => onToggleExpandPenalty(idx)}
                        className={`rounded-2xl border px-3.5 py-3 cursor-pointer transition-colors ${
                          isFinal
                            ? 'bg-rose-50/80 border-rose-300 ring-1 ring-rose-400/20'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="grid grid-cols-12 items-center gap-2">
                          <div className="col-span-8 pr-2 min-w-0">
                            <p
                              className={`text-xs sm:text-sm ${
                                isFinal
                                  ? 'text-rose-700 font-bold'
                                  : 'text-slate-700 font-normal'
                              } ${
                                isExpanded
                                  ? 'whitespace-normal break-words'
                                  : 'truncate'
                              }`}
                            >
                              {penalty.description}
                            </p>
                            {penalty.createdAt && (
                              <p className="text-[11px] font-normal text-slate-400 mt-0.5 tabular-nums">
                                {format(
                                  new Date(penalty.createdAt),
                                  'dd MMM yyyy HH:mm',
                                  { locale: th }
                                )}
                                {isFinal ? ' · ดาเมจปิดฉากที่ทำให้ HP หมด' : ''}
                              </p>
                            )}
                          </div>
                          <span className="col-span-2 text-right text-xs sm:text-sm font-bold text-rose-600 tabular-nums">
                            {penalty.hpChange}
                          </span>
                          <span
                            className={`col-span-2 text-right text-xs sm:text-sm font-bold tabular-nums ${
                              isFinal ? 'text-rose-700' : 'text-indigo-600'
                            }`}
                          >
                            {penalty.cumulative}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Overdue Tasks at Moment of Death */}
              {(selectedDeathLog.snapshotData?.overdueTasks?.length ?? 0) > 0 && (
                <div className="rounded-3xl border border-amber-200/80 bg-amber-50/40 p-4 sm:p-5">
                  <h4 className="text-sm sm:text-base font-bold text-amber-700 mb-3 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      งานที่ค้างส่ง ณ วินาทีที่ HP หมด (
                      {selectedDeathLog.snapshotData.overdueTasks.length} งาน)
                    </span>
                  </h4>
                  <div className="space-y-2">
                    {selectedDeathLog.snapshotData.overdueTasks.map(
                      (t: any, i: number) => (
                        <div
                          key={t.id || i}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-white border border-amber-200/70 text-xs sm:text-sm"
                        >
                          <span className="text-slate-700 font-normal truncate flex-1 min-w-0">
                            {t.title || 'งานไม่มีชื่อ'}
                          </span>
                          <span className="text-amber-700 font-bold tabular-nums shrink-0">
                            เลยกำหนด {Math.max(1, Number(t.delayDays || 1))} วัน
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}

              {/* Stats Snapshot at Death */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/60 text-center">
                  <p className="text-xs font-normal text-slate-500">
                    Level ตอน HP หมด
                  </p>
                  <p className="text-base sm:text-lg font-bold text-indigo-600 tabular-nums mt-0.5">
                    {selectedDeathLog.snapshotData?.statsAtDeath?.level ??
                      (selectedDeathLog.snapshotData?.statsAtDeath as any)
                        ?.newLevel ??
                      '-'}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/60 text-center">
                  <p className="text-xs font-normal text-slate-500">
                    XP ตอน HP หมด
                  </p>
                  <p className="text-base sm:text-lg font-bold text-amber-600 tabular-nums mt-0.5">
                    {selectedDeathLog.snapshotData?.statsAtDeath?.xp ??
                      (selectedDeathLog.snapshotData?.statsAtDeath as any)?.newXp ??
                      '-'}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/60 text-center">
                  <p className="text-xs font-normal text-slate-500">
                    Coins ตอน HP หมด
                  </p>
                  <p className="text-base sm:text-lg font-bold text-emerald-600 tabular-nums mt-0.5">
                    {selectedDeathLog.snapshotData?.statsAtDeath?.availablePoints ??
                      (selectedDeathLog.snapshotData?.statsAtDeath as any)
                        ?.newCoins ??
                      '-'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default HpDeathSnapshotTab;
