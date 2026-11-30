import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Inbox } from 'lucide-react';
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  subMonths,
  startOfDay,
  endOfDay,
  startOfQuarter,
  endOfQuarter,
  isToday,
  isYesterday,
  isThisWeek,
  format
} from 'date-fns';
import { useWorkHistory } from '../../hooks/useWorkHistory';
import { User, Task, Channel } from '../../types';
import { calculateTaskXP } from '../../lib/gameLogic';

// Modular Components
import HistoryHeader from './history/HistoryHeader';
import HistoryFilterBar from './history/HistoryFilterBar';
import HistoryTaskCard from './history/HistoryTaskCard';
import HistoryPagination from './history/HistoryPagination';
import HistoryQuickStats from './history/HistoryQuickStats';

interface WorkHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  channels: Channel[];
  onOpenTask: (task: Task) => void;
}

const WorkHistoryModal: React.FC<WorkHistoryModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  channels,
  onOpenTask
}) => {
  const {
    tasks,
    totalCount,
    loading,
    page,
    setPage,
    filters,
    setFilters
  } = useWorkHistory(currentUser?.id, isOpen);

  const [tempSearch, setTempSearch] = useState('');

  // --- Calculation Logic ---
  const calculateStats = () => {
    if (!tasks.length)
      return {
        totalXp: 0,
        totalTasks: 0,
        completedTasks: 0,
        totalHours: 0,
        overdueTasks: 0,
        revertCount: 0,
        difficultyCounts: { EASY: 0, MEDIUM: 0, HARD: 0 }
      };

    let totalXp = 0;
    let completedTasksCount = 0;
    let totalHours = 0;
    let overdueTasksCount = 0;
    let totalReverts = 0;
    const difficultyCounts = { EASY: 0, MEDIUM: 0, HARD: 0 };

    tasks.forEach((task) => {
      if (
        task.difficulty &&
        (task.difficulty === 'EASY' ||
          task.difficulty === 'MEDIUM' ||
          task.difficulty === 'HARD')
      ) {
        difficultyCounts[task.difficulty]++;
      }
      totalHours += task.estimatedHours || 0;
      totalReverts += task.sla_revert_count || 0;

      if (task.status === 'DONE') {
        completedTasksCount++;
        const xp = calculateTaskXP(task);
        totalXp += xp.total;

        if (task.endDate && task.updatedAt) {
          const deadline = new Date(task.endDate);
          const completed = new Date(task.updatedAt);
          if (completed > deadline) {
            overdueTasksCount++;
          }
        }
      }
    });

    return {
      totalXp,
      totalTasks: totalCount,
      completedTasks: completedTasksCount,
      totalHours,
      overdueTasks: overdueTasksCount,
      revertCount: totalReverts,
      difficultyCounts
    };
  };

  // --- Grouping Logic ---
  const groupTasks = (taskList: Task[]) => {
    const groups: { title: string; tasks: Task[] }[] = [];

    taskList.forEach((task) => {
      const date = task.createdAt ? new Date(task.createdAt) : new Date();
      let title = 'Earlier';

      if (isToday(date)) title = 'วันนี้ (Today)';
      else if (isYesterday(date)) title = 'เมื่อวาน (Yesterday)';
      else if (isThisWeek(date)) title = 'สัปดาห์นี้ (This Week)';
      else title = format(date, 'd MMMM yyyy');

      const existing = groups.find((g) => g.title === title);
      if (existing) existing.tasks.push(task);
      else groups.push({ title, tasks: [task] });
    });

    return groups;
  };

  const stats = calculateStats();
  const taskGroups = groupTasks(tasks);

  const applySearch = () => {
    setFilters((prev) => ({ ...prev, search: tempSearch }));
    setPage(0);
  };

  const shiftMonth = (direction: number) => {
    setFilters((prev) => {
      const nextStart = new Date(prev.startDate);
      nextStart.setMonth(nextStart.getMonth() + direction);

      const newStart = startOfMonth(nextStart);
      const newEnd = endOfMonth(nextStart);

      return { ...prev, startDate: newStart, endDate: newEnd };
    });
    setPage(0);
  };

  const presets = [
    {
      label: 'Today',
      onClick: () => {
        setFilters({
          ...filters,
          startDate: startOfDay(new Date()),
          endDate: endOfDay(new Date())
        });
        setPage(0);
      }
    },
    {
      label: 'This Week',
      onClick: () => {
        setFilters({
          ...filters,
          startDate: startOfWeek(new Date(), { weekStartsOn: 1 }),
          endDate: endOfWeek(new Date(), { weekStartsOn: 1 })
        });
        setPage(0);
      }
    },
    {
      label: 'This Month',
      onClick: () => {
        setFilters({
          ...filters,
          startDate: startOfMonth(new Date()),
          endDate: endOfMonth(new Date())
        });
        setPage(0);
      }
    },
    {
      label: 'Last Month',
      onClick: () => {
        const prev = subMonths(new Date(), 1);
        setFilters({
          ...filters,
          startDate: startOfMonth(prev),
          endDate: endOfMonth(prev)
        });
        setPage(0);
      }
    },
    {
      label: 'This Quarter',
      onClick: () => {
        setFilters({
          ...filters,
          startDate: startOfQuarter(new Date()),
          endDate: endOfQuarter(new Date())
        });
        setPage(0);
      }
    }
  ];

  if (!currentUser) return null;

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-md"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 20 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] as const }}
            className="bg-white w-full max-w-5xl h-[90dvh] sm:h-[85dvh] max-h-[820px] rounded-t-[2rem] sm:rounded-3xl shadow-2xl relative z-10 flex flex-col border border-slate-200 overflow-hidden"
          >
            {/* 1. Compact Header (~64px) */}
            <HistoryHeader
              user={currentUser}
              totalCount={totalCount}
              onClose={onClose}
            />

            {/* 2. Slim Filter Bar (~56px) */}
            <HistoryFilterBar
              filters={filters}
              tempSearch={tempSearch}
              onSearchChange={setTempSearch}
              onApplySearch={applySearch}
              onSetFilters={setFilters}
              onShiftMonth={shiftMonth}
              onSetPage={setPage}
              presets={presets}
            />

            {/* 3. Scrollable Content Area */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-6 bg-gradient-to-b from-slate-50/30 to-white overflow-x-hidden">
              {loading ? (
                <div className="flex flex-col items-center justify-center py-20 gap-4">
                  <div className="relative">
                    <div className="w-12 h-12 border-4 border-indigo-100 rounded-full animate-pulse" />
                    <div className="absolute inset-0 border-4 border-transparent border-t-indigo-500 rounded-full animate-spin" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm sm:text-base font-bold text-slate-800">
                      กำลังดึงประวัติผลงาน...
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5 font-normal">
                      Scanning Work Database
                    </p>
                  </div>
                </div>
              ) : tasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 sm:py-16 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center justify-center mb-4">
                    <Inbox className="w-8 h-8 text-indigo-400/60" />
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-800">
                    ไม่พบประวัติการทำงานในช่วงนี้
                  </h3>
                  <p className="text-xs sm:text-sm mt-1 text-slate-400 font-normal">
                    ลองเปลี่ยนช่วงวันที่หรือสถานะเพื่อค้นหาข้อมูลที่คุณต้องการ
                  </p>
                  <button
                    onClick={() => {
                      setTempSearch('');
                      setFilters({ ...filters, status: 'ALL', search: '' });
                      setPage(0);
                    }}
                    className="mt-5 px-5 py-2 bg-indigo-50 text-indigo-600 rounded-xl text-xs font-bold hover:bg-indigo-600 hover:text-white transition-all border border-indigo-200/70"
                  >
                    ล้างตัวกรองทั้งหมด (Reset Filters)
                  </button>
                </div>
              ) : (
                <div className="max-w-4xl mx-auto space-y-8">
                  {/* Personal Insights Header */}
                  <HistoryQuickStats stats={stats} isCollapsed={false} />

                  <div className="space-y-8">
                    {taskGroups.map((group) => (
                      <div key={group.title} className="space-y-3">
                        <div className="flex items-center gap-3">
                          <div className="h-px bg-slate-200/60 flex-1" />
                          <h4 className="text-[11px] font-bold text-slate-500 whitespace-nowrap bg-white px-3.5 py-1 rounded-full border border-slate-200/80 shadow-2xs">
                            {group.title}
                          </h4>
                          <div className="h-px bg-slate-200/60 flex-1" />
                        </div>

                        <motion.div
                          className="grid gap-3"
                          initial="hidden"
                          animate="visible"
                          variants={{
                            visible: { transition: { staggerChildren: 0.04 } }
                          }}
                        >
                          {group.tasks.map((task) => (
                            <HistoryTaskCard
                              key={task.id}
                              task={task}
                              channels={channels}
                              onClick={() => onOpenTask(task)}
                              isLean={false}
                            />
                          ))}
                        </motion.div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 4. Sticky Footer / Pagination */}
            {tasks.length > 0 && (
              <HistoryPagination
                page={page}
                totalCount={totalCount}
                pageSize={20}
                loading={loading}
                onPageChange={setPage}
              />
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
};

export default WorkHistoryModal;
