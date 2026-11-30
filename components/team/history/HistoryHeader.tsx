import React from 'react';
import { History as HistoryIcon, X } from 'lucide-react';
import { User } from '../../../types';

interface HistoryHeaderProps {
  user: User;
  totalCount: number;
  onClose: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

const HistoryHeader: React.FC<HistoryHeaderProps> = ({
  user,
  totalCount,
  onClose
}) => {
  return (
    <div className="flex-shrink-0 px-4 sm:px-6 py-3.5 bg-gradient-to-r from-indigo-50/90 via-purple-50/60 to-pink-50/60 border-b border-slate-200/80 flex items-center justify-between gap-3">
      {/* Left: Compact Icon + User Identity & Title */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-indigo-600 text-white shadow-sm shadow-indigo-500/20 flex items-center justify-center shrink-0">
          <HistoryIcon className="w-5 h-5" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              ประวัติการทำงาน · {user.name}
            </h2>
            {user.position && (
              <span className="hidden sm:inline-block px-2 py-0.5 rounded-lg bg-white/80 border border-slate-200/70 text-[11px] font-normal text-slate-500">
                {user.position}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 font-normal truncate">
            สรุปผลงานและไทม์ไลน์งานที่ทำสำเร็จทั้งหมดของคุณ
          </p>
        </div>
      </div>

      {/* Right: Compact Total Count Pill + Close Button */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="h-9 px-3.5 rounded-xl bg-white/90 border border-indigo-100/90 shadow-2xs flex items-center gap-2 tabular-nums">
          <span className="text-[11px] font-normal text-slate-500 hidden sm:inline">
            จำนวนงานทั้งหมด
          </span>
          <span className="text-sm sm:text-base font-bold text-indigo-600 leading-none">
            {totalCount.toLocaleString()}
          </span>
          <span className="text-xs font-normal text-slate-400">งาน</span>
        </div>

        <button
          onClick={onClose}
          className="w-9 h-9 rounded-xl bg-white/80 hover:bg-rose-500 text-slate-400 hover:text-white border border-slate-200/70 hover:border-rose-500 transition-colors flex items-center justify-center shadow-2xs shrink-0"
          aria-label="ปิดหน้าต่าง"
        >
          <X className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
      </div>
    </div>
  );
};

export default HistoryHeader;
