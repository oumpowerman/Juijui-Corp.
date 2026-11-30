import React from 'react';
import {
  Users,
  User,
  Calendar,
  Layers,
  UserCircle,
  LayoutGrid,
  List,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { format, addWeeks } from 'date-fns';
import { th } from 'date-fns/locale';

type GroupMode = 'DATE' | 'CHANNEL' | 'ROLE';
type ViewMode = 'GRID' | 'LIST';

interface WorkloadControlsProps {
  tabMode: 'TEAM' | 'ME';
  setTabMode: (tab: 'TEAM' | 'ME') => void;
  groupMode: GroupMode;
  setGroupMode: (mode: GroupMode) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  currentDate: Date;
  setCurrentDate: (date: Date) => void;
  weekStart: Date;
  weekEnd: Date;
}

const WorkloadControls: React.FC<WorkloadControlsProps> = ({
  tabMode,
  setTabMode,
  groupMode,
  setGroupMode,
  viewMode,
  setViewMode,
  currentDate,
  setCurrentDate,
  weekStart,
  weekEnd
}) => {
  return (
    <div className="px-4 sm:px-6 py-2.5 bg-slate-50/90 border-b border-slate-200/80 flex flex-col md:flex-row items-center justify-between shrink-0 gap-2.5 overflow-hidden">
      {/* Mode Switcher Tabs (h-9 uniform height) */}
      <div className="flex bg-white p-0.5 rounded-xl border border-slate-200/90 shadow-2xs shrink-0 w-full md:w-auto">
        <button
          onClick={() => setTabMode('TEAM')}
          className={`h-8 px-3.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all flex-1 md:flex-initial ${
            tabMode === 'TEAM'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>ภาพรวมทีม</span>
        </button>
        <button
          onClick={() => setTabMode('ME')}
          className={`h-8 px-3.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all flex-1 md:flex-initial ${
            tabMode === 'ME'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          <span>ของฉัน (My Focus)</span>
        </button>
      </div>

      {/* Switchable Controls with Framer Motion */}
      <AnimatePresence mode="popLayout" initial={false}>
        {tabMode === 'ME' ? (
          <motion.div
            key="me-controls"
            initial={{ opacity: 0, x: 16, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 16, scale: 0.96 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="flex flex-row items-center gap-2 sm:gap-3 w-full md:w-auto overflow-x-auto scrollbar-hide shrink-0"
          >
            <div className="flex items-center gap-2 w-full md:w-auto">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider hidden md:block whitespace-nowrap">
                Group By:
              </span>
              <div className="flex bg-white p-0.5 rounded-xl border border-slate-200/90 shadow-2xs flex-1 md:flex-none">
                <button
                  onClick={() => setGroupMode('DATE')}
                  className={`flex-1 h-8 flex items-center justify-center gap-1.5 px-3 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    groupMode === 'DATE'
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>วันส่ง</span>
                </button>
                <button
                  onClick={() => setGroupMode('CHANNEL')}
                  className={`flex-1 h-8 flex items-center justify-center gap-1.5 px-3 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    groupMode === 'CHANNEL'
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>ช่องรายการ</span>
                </button>
                <button
                  onClick={() => setGroupMode('ROLE')}
                  className={`flex-1 h-8 flex items-center justify-center gap-1.5 px-3 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    groupMode === 'ROLE'
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <UserCircle className="w-3.5 h-3.5" />
                  <span>หน้าที่</span>
                </button>
              </div>
            </div>

            {/* View Mode Toggle */}
            <div className="flex bg-white p-0.5 rounded-xl border border-slate-200/90 shadow-2xs shrink-0">
              <button
                onClick={() => setViewMode('GRID')}
                className={`h-8 w-8 flex items-center justify-center rounded-lg transition-all ${
                  viewMode === 'GRID'
                    ? 'bg-indigo-50 text-indigo-600'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
                title="Grid View"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('LIST')}
                className={`h-8 w-8 flex items-center justify-center rounded-lg transition-all ${
                  viewMode === 'LIST'
                    ? 'bg-indigo-50 text-indigo-600'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
                title="List View"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="team-controls"
            initial={{ opacity: 0, x: -16, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -16, scale: 0.96 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="flex items-center justify-between bg-white p-0.5 rounded-xl border border-slate-200/90 shadow-2xs w-full md:w-auto shrink-0"
          >
            <button
              onClick={() => setCurrentDate(addWeeks(currentDate, -1))}
              className="h-8 w-8 flex items-center justify-center hover:bg-slate-100 rounded-lg transition-colors text-slate-500"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-center text-slate-700 min-w-[120px] px-2 whitespace-nowrap tabular-nums">
              {format(weekStart, 'd MMM', { locale: th })} -{' '}
              {format(weekEnd, 'd MMM', { locale: th })}
            </span>
            <button
              onClick={() => setCurrentDate(addWeeks(currentDate, 1))}
              className="h-8 w-8 flex items-center justify-center hover:bg-slate-100 rounded-lg transition-colors text-slate-500"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default WorkloadControls;
