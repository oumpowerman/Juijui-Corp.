import React from 'react';
import {
  X,
  History as HistoryIcon,
  Timer,
  AlertTriangle,
  Clock
} from 'lucide-react';
import { User as UserType } from '../../../types';
import { formatWorkload } from './workloadConstants';

interface WorkloadHeaderProps {
  currentUser: UserType;
  totalHours: number;
  activeTasksCount: number;
  overdueCount: number;
  todayCount: number;
  onOpenHistory?: () => void;
  onClose: () => void;
}

const WorkloadHeader: React.FC<WorkloadHeaderProps> = ({
  currentUser,
  totalHours,
  activeTasksCount,
  overdueCount,
  todayCount,
  onOpenHistory,
  onClose
}) => {
  return (
    <div className="px-4 sm:px-6 py-3.5 bg-indigo-600 text-white shrink-0 relative overflow-hidden border-b border-indigo-500/40">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 relative z-10">
        {/* Left: Compact User Avatar & Greeting */}
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.name}
              referrerPolicy="no-referrer"
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl object-cover bg-white border border-white/30 shadow-xs shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold leading-tight truncate">
                สวัสดี, {currentUser.name.split(' ')[0]}! 👋
              </h2>
              <p className="text-indigo-100 text-xs font-normal truncate mt-0.5">
                รายการงานที่ค้างและภาระงานปัจจุบันของคุณ
              </p>
            </div>
          </div>

          {/* Mobile Action Buttons (History & Close) */}
          <div className="flex lg:hidden items-center gap-1.5 shrink-0">
            {onOpenHistory && (
              <button
                onClick={onOpenHistory}
                className="w-9 h-9 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-xl transition-colors text-white group"
                title="ดูประวัติการทำงาน"
                aria-label="ดูประวัติการทำงาน"
              >
                <HistoryIcon className="w-4 h-4 group-hover:rotate-[-45deg] transition-transform" />
              </button>
            )}
            <button
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center bg-white/20 hover:bg-rose-500 rounded-xl transition-colors text-white"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right: Inline Compact Stats Pills + Desktop Action Buttons */}
        <div className="flex items-center justify-between lg:justify-end gap-2 sm:gap-2.5 overflow-x-auto scrollbar-hide">
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 tabular-nums">
            {/* Total Hours Badge */}
            <div className="h-8 flex items-center gap-1.5 bg-indigo-500/80 px-3 rounded-xl border border-indigo-400/70 backdrop-blur-md text-white whitespace-nowrap">
              <Timer className="w-3.5 h-3.5 text-yellow-300 shrink-0" />
              <span className="text-xs font-bold">
                Load: {formatWorkload(totalHours)}
              </span>
            </div>

            {/* Active Tasks Badge */}
            <div className="h-8 flex items-center gap-1.5 bg-indigo-950/35 px-3 rounded-xl border border-white/15 backdrop-blur-md whitespace-nowrap">
              <div className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse shrink-0" />
              <span className="text-xs font-bold">{activeTasksCount} Active</span>
            </div>

            {/* Overdue Badge */}
            {overdueCount > 0 && (
              <div className="h-8 flex items-center gap-1.5 bg-rose-500/90 px-3 rounded-xl border border-rose-400/80 backdrop-blur-md text-white whitespace-nowrap shadow-2xs">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span className="text-xs font-bold">{overdueCount} งานล่าช้า</span>
              </div>
            )}

            {/* Due Today Badge */}
            {todayCount > 0 && (
              <div className="h-8 flex items-center gap-1.5 bg-amber-500/90 px-3 rounded-xl border border-amber-400/80 backdrop-blur-md text-white whitespace-nowrap">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="text-xs font-bold">{todayCount} ส่งวันนี้</span>
              </div>
            )}
          </div>

          {/* Desktop Action Buttons */}
          <div className="hidden lg:flex items-center gap-1.5 pl-1 border-l border-indigo-400/40 shrink-0">
            {onOpenHistory && (
              <button
                onClick={onOpenHistory}
                className="w-9 h-9 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-xl transition-colors text-white group"
                title="ดูประวัติการทำงาน"
                aria-label="ดูประวัติการทำงาน"
              >
                <HistoryIcon className="w-4 h-4 group-hover:rotate-[-45deg] transition-transform" />
              </button>
            )}
            <button
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center bg-white/20 hover:bg-rose-500 rounded-xl transition-colors text-white"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WorkloadHeader;
