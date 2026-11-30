
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Task, Channel, User, MasterOption } from '../types';
import { format, endOfWeek, eachDayOfInterval, isSameWeek, isToday, addWeeks, differenceInCalendarDays } from 'date-fns';
import { 
  ChevronLeft, ChevronRight, Check, X, ClipboardList, 
  History as HistoryIcon 
} from 'lucide-react';
import MentorTip from './MentorTip';
import { useRewards } from '../hooks/useRewards';
import MemberManagementModal from './member-management'; 
import MemberDetailModal from './MemberDetailModal'; 
import { useTeam } from '../hooks/useTeam';
import RewardShop from './RewardShop';
import RewardHistory from './RewardHistory';

// Import New Sub-components
import TeamHeader from './team/TeamHeader';
import TeamPoolRow from './team/TeamPoolRow';
import TeamMemberRow from './team/TeamMemberRow';
import MyWorkloadModal from './team/MyWorkloadModal'; 
import WorkHistoryModal from './team/WorkHistoryModal';
import MobileTeamList from './team/MobileTeamList'; 
import TeamToolbar from './team/TeamToolbar'; // NEW
import TeamPagination from './team/TeamPagination'; // NEW
import InternManagementView from './team/intern/index';
import RandomizerModal from './team/RandomizerModal';
import { OverdueTasksSection } from './team/OverdueTasksSection';
import TeamTaskDuplicateModal, { TeamTaskDuplicateRequest } from './team/modals/TeamTaskDuplicateModal';
import TeamTaskContextMenu, { TeamTaskContextMenuState } from './team/modals/TeamTaskContextMenu';
import TeamHpPenaltyAuditModal from './team/modals/TeamHpPenaltyAuditModal';

// Lazy Load Tribunal Components
const TribunalReportModal = React.lazy(() => import('./team/TribunalReportModal'));

import { useInterns } from '../hooks/useInterns';
import AppBackground, { BackgroundTheme } from './common/AppBackground';
import { useTaskContext } from '../context/TaskContext';
import { useGlobalDialog } from '../context/GlobalDialogContext';

// Import DnD Hook
import { useTeamDragDrop } from '../hooks/useTeamDragDrop';

// Import New Logic Hooks
import { useTeamFilters } from '../hooks/useTeamFilters';
import { useTeamData } from '../hooks/useTeamData';
import { useMasterData } from '../hooks/useMasterData';

interface TeamViewProps {
  tasks: Task[];
  channels: Channel[];
  users: User[];
  currentUser: User | null;
  onEditTask: (task: Task, currentViewMode?: string) => void;
  onApproveMember?: (id: string) => void;
  onRemoveMember?: (id: string) => void;
  onToggleStatus?: (id: string, currentStatus: boolean) => void; 
  onAdjustStats?: (userId: string, adjustments: { hp?: number, xp?: number, points?: number }) => void;
  onOpenSettings: () => void;
  onAddTask?: (type?: any) => void; 
  onMoveTask?: (task: Task) => void; 
  onDeleteTask?: (taskId: string, taskType?: 'CONTENT' | 'TASK') => void;
  onOpenReviewByTaskId?: (taskId: string) => void;
}

export type ColorLensMode = 'STATUS' | 'PRIORITY' | 'TYPE';

const TeamView: React.FC<TeamViewProps> = ({ 
  tasks, 
  channels,
  users, 
  currentUser,
  onEditTask, 
  onApproveMember, 
  onRemoveMember, 
  onToggleStatus,
  onAdjustStats,
  onAddTask,
  onMoveTask,
  onDeleteTask,
  onOpenReviewByTaskId
}) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<'TEAM' | 'INTERNS'>('TEAM');
  const [direction, setDirection] = useState(0);

  const handleSetViewMode = (newMode: 'TEAM' | 'INTERNS') => {
    if (newMode === viewMode) return;
    setDirection(newMode === 'INTERNS' ? 1 : -1);
    setViewMode(newMode);
  };
  
  // --- UI CONTROLS ---
  const [isWorkloadModalOpen, setIsWorkloadModalOpen] = useState(false);
  const [isWorkHistoryOpen, setIsWorkHistoryOpen] = useState(false);
  const [isShopOpen, setIsShopOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isManageModalOpen, setIsManageModalOpen] = useState(false);
  const [isRandomizerOpen, setIsRandomizerOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isHpAuditOpen, setIsHpAuditOpen] = useState(false);
  const [hpAuditTargetUserId, setHpAuditTargetUserId] = useState<string | null>(null);
  const [selectedMember, setSelectedMember] = useState<User | null>(null);
  const [duplicateRequest, setDuplicateRequest] = useState<TeamTaskDuplicateRequest | null>(null);
  const [taskContextMenu, setTaskContextMenu] = useState<TeamTaskContextMenuState | null>(null);
  const { showConfirm } = useGlobalDialog();

  // --- HOOKS ---
  const { 
    rewards, 
    allRedemptions, 
    userRedemptions, 
    redeemReward, 
    useReward,
    adminUpdateRedemption,
    fetchAllRedemptions 
  } = useRewards(currentUser);
  const { updateMember } = useTeam();
  const { masterOptions } = useMasterData(); // Fetch here for modal
  const internData = useInterns(viewMode === 'INTERNS'); // Lazy load interns only when needed
  
  const isAdmin = currentUser?.role === 'ADMIN';
  const canAuditHp = useMemo(() => {
      if (!currentUser) return false;
      if (currentUser.role === 'ADMIN') return true;
      const pos = (currentUser.position || '').trim().toUpperCase();
      return pos === 'CEO' || /\bCEO\b/.test(pos);
  }, [currentUser]);

  // --- 1. FILTER HOOK ---
  const {
      viewScope, setViewScope,
      searchQuery, setSearchQuery,
      selectedPosition, setSelectedPosition,
      availablePositions, resetFilters
  } = useTeamFilters(users, currentUser);

  // --- Date Logic (Memoized) ---
  const { start, end, weekDays } = useMemo(() => {
      const d = new Date(currentDate);
      const day = d.getDay();
      const diff = (day === 0 ? -6 : 1); // Monday start
      d.setDate(d.getDate() - day + diff);
      d.setHours(0, 0, 0, 0);
      
      const start = new Date(d);
      const end = endOfWeek(currentDate, { weekStartsOn: 1 });
      const weekDays = eachDayOfInterval({ start, end });
      return { start, end, weekDays };
  }, [currentDate]);

  // --- 2. DATA HOOK (The Heavy Lifter) ---
  const { visibleUsers, userTaskMap, pagination } = useTeamData({
      allUsers: users,
      allTasks: tasks,
      currentUser,
      filters: { scope: viewScope, search: searchQuery, position: selectedPosition },
      dateRange: { start, end },
      pageSize: 10 // Show 10 people per page for performance
  });

  // 🚀 Lazy-load completed tasks for this week's Team View on-demand (only when TeamView is open)
  const { fetchCompletedTasks } = useTaskContext();
  const startTime = start ? start.getTime() : 0;
  const endTime = end ? end.getTime() : 0;
  useEffect(() => {
      if (start && end) {
          fetchCompletedTasks({ startDate: start, endDate: end });
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startTime, endTime, fetchCompletedTasks]);

  // --- Pool Tasks Logic (Global, not per user) ---
  const { teamPoolTasks, unassignedTasks } = useMemo(() => {
      // Logic for pool tasks remains mostly same, just checking date range
      const generalTasks = tasks.filter(t => t.type === 'TASK' && t.status !== 'DONE');
      
      const tasksInWeek = generalTasks.filter(t => {
          const taskStart = new Date(t.startDate); taskStart.setHours(0,0,0,0);
          const taskEnd = new Date(t.endDate); taskEnd.setHours(23,59,59,999);
          return taskStart <= end && taskEnd >= start;
      });

      return {
          teamPoolTasks: tasksInWeek.filter(t => t.assigneeType === 'TEAM' && (!t.assigneeIds || t.assigneeIds.length === 0)),
          unassignedTasks: tasksInWeek.filter(t => t.assigneeType !== 'TEAM' && (!t.assigneeIds || t.assigneeIds.length === 0))
      };
  }, [tasks, start, end]);

  // --- Overdue Tasks Logic (Unfinished tasks from prior weeks) ---
  const overdueTasks = useMemo(() => {
      return tasks.filter(t => {
          // Task must not be completed
          if (t.status === 'DONE') return false;

          // Task must be a general task type (not a content type)
          if (t.type !== 'TASK') return false;

          // If the current user is not an Admin, they should only see their own assigned tasks
          const isAdmin = currentUser?.role === 'ADMIN';
          if (!isAdmin) {
              const currentUserId = currentUser?.id;
              if (!currentUserId || !t.assigneeIds?.includes(currentUserId)) {
                  return false;
              }
          }

          // Task must have an end date prior to the current selected week's start date
          if (!t.endDate) return false;
          const taskEnd = new Date(t.endDate);
          taskEnd.setHours(23, 59, 59, 999);

          return taskEnd < start;
      });
  }, [tasks, start, currentUser]);

  // --- Optimized Helper ---
  const isTaskOnDay = useCallback((task: Task, day: Date) => {
      const taskStart = new Date(task.startDate); taskStart.setHours(0,0,0,0);
      const taskEnd = new Date(task.endDate); taskEnd.setHours(23,59,59,999);
      const targetDayStart = new Date(day); targetDayStart.setHours(0,0,0,0);
      const targetDayEnd = new Date(day); targetDayEnd.setHours(23,59,59,999);
      
      return (taskStart <= targetDayEnd) && (taskEnd >= targetDayStart);
  }, []);

  // --- DnD Hook Initialization ---
  const [dragOffsetDays, setDragOffsetDays] = useState(0);
  const { handleDragStart, handleDragOver, handleDrop } = useTeamDragDrop({
    tasks,
    onDragStartExtra: (taskId, clickDate) => {
        const task = tasks.find(t => t.id === taskId);
        if (!task) return;

        const start = new Date(task.startDate);
        const diffDays = differenceInCalendarDays(clickDate, start);

        setDragOffsetDays(diffDays);
    },
    onTaskMove: (taskId, newAssigneeId, newDate) => {
        const task = tasks.find(t => t.id === taskId);
        if (task && onMoveTask) {
            const oldStart = new Date(task.startDate);
            const oldEnd = new Date(task.endDate);

            const correctedStart = new Date(newDate);
            correctedStart.setDate(correctedStart.getDate() - dragOffsetDays);

            const duration = oldEnd.getTime() - oldStart.getTime();

            const newStart = correctedStart;
            const newEnd = new Date(newStart.getTime() + duration);

            const updatedTask = {
                ...task,
                assigneeIds: [newAssigneeId],
                startDate: newStart,
                endDate: newEnd,
                isUnscheduled: false
            };

            onMoveTask(updatedTask);
        }
    },
    onTaskDuplicate: (taskId, targetUserId, targetDate) => {
        const task = tasks.find(t => t.id === taskId);
        if (!task) return;

        const oldStart = new Date(task.startDate);
        const oldEnd = new Date(task.endDate);

        const correctedStart = new Date(targetDate);
        correctedStart.setDate(correctedStart.getDate() - dragOffsetDays);

        const duration = Math.max(0, oldEnd.getTime() - oldStart.getTime());
        const newStart = correctedStart;
        const newEnd = new Date(newStart.getTime() + duration);

        const targetUser = users.find(u => u.id === targetUserId);

        setDuplicateRequest({
            sourceTask: task,
            targetUserId,
            targetUser,
            startDate: newStart,
            endDate: newEnd,
        });
    }
  });

  // --- Right-Click Context Menu Handlers on Task Pills ---
  const handleTaskContextMenu = useCallback((e: React.MouseEvent, task: Task, userId: string, date: Date) => {
      setTaskContextMenu({
          x: e.clientX,
          y: e.clientY,
          task,
          userId: userId || task.assigneeIds?.[0] || '',
          date,
      });
  }, []);

  const handleContextDuplicate = useCallback((task: Task, userId: string, _clickedDate: Date) => {
      const start = task.startDate instanceof Date ? task.startDate : new Date(task.startDate);
      const end = task.endDate instanceof Date ? task.endDate : new Date(task.endDate);
      const resolvedUserId = userId || task.assigneeIds?.[0] || '';
      const targetUser = users.find(u => u.id === resolvedUserId);

      setDuplicateRequest({
          sourceTask: task,
          targetUserId: resolvedUserId,
          targetUser,
          startDate: start,
          endDate: end,
      });
  }, [users]);

  const handleContextDelete = useCallback(async (task: Task) => {
      if (!onDeleteTask) return;
      await onDeleteTask(task.id, task.type === 'CONTENT' ? 'CONTENT' : 'TASK');
  }, [onDeleteTask]);

  // --- Handlers ---
  const nextWeek = () => setCurrentDate(prev => addWeeks(prev, 1));
  const prevWeek = () => setCurrentDate(prev => addWeeks(prev, -1));
  const goToToday = () => setCurrentDate(new Date());

  const handleAction = async (action: 'APPROVE' | 'REMOVE' | 'TOGGLE_STATUS', userId: string, currentStatus?: boolean) => {
      if (action === 'APPROVE') {
          await onApproveMember?.(userId);
      } else if (action === 'REMOVE') {
          await onRemoveMember?.(userId);
      } else if (action === 'TOGGLE_STATUS' && onToggleStatus && currentStatus !== undefined) {
          await onToggleStatus(userId, currentStatus);
      }
  };

  const pendingMembers = useMemo(() => users.filter(u => !u.isApproved && u.isActive), [users]);

  const [bgTheme, setBgTheme] = useState<BackgroundTheme>('pastel-blue');
  const themes: BackgroundTheme[] = [
    'pastel-pink', // Soft Pink
    'pastel-blue', // Soft Blue
    'pastel-green', // Soft Green
    'pastel-purple', // Soft Purple
    'pastel-orange', // Soft Orange
    'pastel-yellow', // Soft Yellow
    'pastel-teal'  // Soft Teal
  ];

  useEffect(() => {
    setBgTheme(themes[Math.floor(Math.random() * themes.length)]);
  }, []);

  const variants = {
    enter: (direction: number) => ({
      x: direction > 0 ? 24 : -24,
      opacity: 0
    }),
    center: {
      zIndex: 20,
      x: 0,
      opacity: 1
    },
    exit: (direction: number) => ({
      zIndex: 0,
      x: direction < 0 ? 24 : -24,
      opacity: 0
    })
  };

  return (
    <AppBackground theme={bgTheme} pattern="grid" className="min-h-screen w-full max-w-full overflow-x-hidden p-4 sm:p-6 md:p-8 space-y-6 animate-in fade-in duration-500 pb-20 transition-colors duration-1000 relative z-10">
      
      <div className="relative z-10 space-y-6 w-full min-w-0">
        <MentorTip moduleId="TEAM" />
        
        {/* Header */}
        <TeamHeader 
            onAddTask={onAddTask}
            onManageClick={() => setIsManageModalOpen(true)}
            currentUser={currentUser}
            isShopOpen={isShopOpen}
            toggleShop={() => setIsShopOpen(!isShopOpen)}
            viewMode={viewMode}
            setViewMode={handleSetViewMode}
            onOpenRandomizer={() => setIsRandomizerOpen(true)}
            onOpenReport={() => setIsReportModalOpen(true)}
            canAuditHp={canAuditHp}
            onOpenHpAudit={() => {
                setHpAuditTargetUserId(null);
                setIsHpAuditOpen(true);
            }}
        />

        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={viewMode}
            custom={direction}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{
              x: { type: "spring", stiffness: 300, damping: 30 },
              opacity: { duration: 0.25 }
            }}
            className="space-y-6 relative z-20 w-full min-w-0"
          >
            {viewMode === 'TEAM' ? (
              <>
                {/* Overdue/Backlog Tasks */}
                <OverdueTasksSection 
                    overdueTasks={overdueTasks}
                    users={users}
                    channels={channels}
                    onEditTask={onEditTask}
                    isAdmin={isAdmin}
                    onOpenReview={onOpenReviewByTaskId}
                />



                {/* Pending Approvals */}
                {isAdmin && pendingMembers.length > 0 && (
                    <div className="bg-orange-50 border border-orange-100 rounded-2xl p-4 animate-in slide-in-from-top-2">
                        <h3 className="font-bold text-orange-800 mb-3 flex items-center text-sm">
                            <span className="bg-orange-200 text-orange-800 px-2 py-0.5 rounded-lg mr-2 text-xs">Waiting</span>
                            รออนุมัติเข้าทีม ({pendingMembers.length})
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                            {pendingMembers.map(member => (
                                <div key={member.id} className="bg-white p-3 rounded-xl shadow-sm border border-orange-100 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        {member.avatarUrl ? (
                                            <img src={member.avatarUrl} className="w-10 h-10 rounded-full object-cover bg-gray-200" />
                                        ) : (
                                            <div className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center text-gray-500 font-bold">{member.name.charAt(0)}</div>
                                        )}
                                        <div>
                                            <p className="font-bold text-sm text-gray-800">{member.name}</p>
                                            <p className="text-xs text-gray-500">{member.position || 'No Position'}</p>
                                        </div>
                                    </div>
                                    <div className="flex gap-1">
                                        <button onClick={() => handleAction('APPROVE', member.id)} className="p-2 bg-green-100 text-green-600 rounded-lg hover:bg-green-200 transition-colors"><Check className="w-4 h-4" /></button>
                                        <button onClick={() => handleAction('REMOVE', member.id)} className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors"><X className="w-4 h-4" /></button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* --- CONTROLS ROW: Date & Toolbar --- */}
                <div className="flex flex-col xl:flex-row justify-between items-stretch xl:items-center gap-2.5 relative z-[150] bg-white/85 backdrop-blur-xl py-2.5 px-3 sm:px-4 rounded-2xl sm:rounded-3xl border border-white/80 shadow-md shadow-indigo-500/5 max-w-full overflow-x-auto lg:overflow-visible no-scrollbar">
                  
                  {/* Date Navigator (h-10 uniform height) */}
                  <div className="flex items-center bg-slate-50/90 h-10 px-1 rounded-xl border border-slate-200/80 w-fit shrink-0 mx-auto xl:mx-0">
                    <button
                      onClick={prevWeek}
                      className="h-8 w-8 flex items-center justify-center hover:bg-white hover:shadow-2xs rounded-lg text-slate-500 transition-all"
                      aria-label="สัปดาห์ก่อนหน้า"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <div className="flex items-center gap-1.5 px-2.5 sm:px-3">
                      <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">
                        {isSameWeek(currentDate, new Date(), { weekStartsOn: 1 }) ? 'สัปดาห์นี้' : 'ช่วงวันที่'}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-indigo-600 tabular-nums whitespace-nowrap">
                        {format(start, 'd MMM')} - {format(end, 'd MMM')}
                      </span>
                    </div>
                    <button
                      onClick={nextWeek}
                      className="h-8 w-8 flex items-center justify-center hover:bg-white hover:shadow-2xs rounded-lg text-slate-500 transition-all"
                      aria-label="สัปดาห์ถัดไป"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    {!isSameWeek(currentDate, new Date(), { weekStartsOn: 1 }) && (
                      <div className="border-l border-slate-200 pl-1.5 ml-1">
                        <button
                          onClick={goToToday}
                          className="h-7 px-2.5 text-xs font-bold bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100 transition-colors"
                        >
                          Today
                        </button>
                      </div>
                    )}
                  </div>
                  
                  {/* View Controls & Filter Toolbar */}
                  <div className="flex flex-col md:flex-row flex-wrap xl:flex-nowrap gap-2 w-full xl:w-auto items-center justify-end min-w-0">
                    <div className="w-full md:w-auto overflow-visible min-w-0">
                      <TeamToolbar 
                        viewScope={viewScope} setViewScope={setViewScope}
                        searchQuery={searchQuery} setSearchQuery={setSearchQuery}
                        selectedPosition={selectedPosition} setSelectedPosition={setSelectedPosition}
                        availablePositions={availablePositions}
                        onReset={resetFilters}
                      />
                    </div>

                    {/* Subtle Vertical Divider on Desktop */}
                    <div className="hidden md:block w-px h-6 bg-slate-200/80 mx-0.5 shrink-0" />
                    
                    {/* My Tasks & Work History Buttons (h-10 uniform height) */}
                    <div className="flex gap-2 w-full md:w-auto shrink-0 justify-end">
                      <button 
                        onClick={() => setIsWorkloadModalOpen(true)}
                        className="flex-1 md:flex-none h-10 flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-bold transition-all bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border border-indigo-200/60 justify-center min-w-fit active:scale-95 whitespace-nowrap"
                        title="My Tasks (งานของฉัน)"
                      >
                        <ClipboardList className="w-4 h-4 shrink-0" />
                        <span className="hidden 2xl:inline">My Tasks</span>
                        <span className="2xl:hidden">Tasks</span>
                      </button>

                      <button 
                        onClick={() => setIsWorkHistoryOpen(true)}
                        className="flex-1 md:flex-none h-10 flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-bold transition-all bg-slate-100/90 text-slate-600 hover:bg-slate-200/80 border border-slate-200/80 justify-center group min-w-fit active:scale-95 whitespace-nowrap"
                        title="Work History (ประวัติการทำงาน)"
                      >
                        <HistoryIcon className="w-4 h-4 shrink-0 group-hover:rotate-[-45deg] transition-transform" />
                        <span className="hidden 2xl:inline">Work History</span>
                        <span className="2xl:hidden">History</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* --- MOBILE VIEW (Card List) --- */}
                <div className="block md:hidden">
                    <MobileTeamList 
                        users={visibleUsers}
                        userTaskMap={userTaskMap}
                        weekDays={weekDays}
                        onEditTask={onEditTask}
                        onSelectUser={setSelectedMember}
                        channels={channels}
                        masterOptions={masterOptions}
                        currentUser={currentUser}
                        onOpenReview={onOpenReviewByTaskId}
                    />
                    {/* Mobile Pagination */}
                    <div className="mt-4">
                         <TeamPagination 
                            currentPage={pagination.currentPage}
                            totalPages={pagination.totalPages}
                            totalItems={pagination.totalItems}
                            onPageChange={pagination.setCurrentPage}
                         />
                    </div>
                </div>

                {/* --- DESKTOP VIEW: GANG TABLE --- */}
                <div className="hidden md:block bg-white rounded-3xl shadow-sm border border-gray-200 overflow-visible">
                  {/* Table Header - Non-sticky (scrolls with content) */}
                  <div className="grid grid-cols-8 border-b border-gray-200 bg-gray-50 rounded-t-3xl relative z-10">
                     <div className="col-span-1 py-4 px-4 text-xs font-black text-gray-400 uppercase tracking-wider border-[#0053ff]">สมาชิก ({pagination.totalItems})</div>
                     {weekDays.map(day => (
                         <div key={day.toString()} className={`col-span-1 py-3 text-center border-l border-gray-100 ${isToday(day) ? 'bg-indigo-50/50' : ''}`}>
                             <p className="text-xs text-gray-400 uppercase font-semibold">{format(day, 'EEE')}</p>
                             <p className={`text-sm font-bold ${isToday(day) ? 'text-indigo-600' : 'text-gray-700'}`}>{format(day, 'dd')}</p>
                         </div>
                     ))}
                  </div>

                  <div className="divide-y divide-gray-100">
                      {/* Team Pool Rows (Show only on Page 1) */}
                      {pagination.currentPage === 1 && (
                          <>
                              <TeamPoolRow type="POOL" tasks={teamPoolTasks} weekDays={weekDays} onEditTask={onEditTask} isTaskOnDay={isTaskOnDay} onDragStart={handleDragStart} onTaskContextMenu={handleTaskContextMenu} isAdmin={isAdmin} onOpenReview={onOpenReviewByTaskId} />
                              <TeamPoolRow type="UNASSIGNED" tasks={unassignedTasks} weekDays={weekDays} onEditTask={onEditTask} isTaskOnDay={isTaskOnDay} onDragStart={handleDragStart} onTaskContextMenu={handleTaskContextMenu} isAdmin={isAdmin} onOpenReview={onOpenReviewByTaskId} />
                          </>
                      )}

                      {/* Member Rows */}
                      {visibleUsers.map(user => (
                          <TeamMemberRow 
                              key={user.id}
                              user={user}
                              tasks={userTaskMap.get(user.id) || []}
                              weekDays={weekDays}
                              currentUser={currentUser}
                              onEditTask={onEditTask}
                              onSelectUser={setSelectedMember}
                              isTaskOnDay={isTaskOnDay}
                              onDragStart={handleDragStart}
                              onDragOver={handleDragOver}
                              onDrop={handleDrop}
                              onTaskContextMenu={handleTaskContextMenu}
                              channels={channels}
                              masterOptions={masterOptions}
                              onOpenReview={onOpenReviewByTaskId}
                          />
                      ))}
                  </div>
                  
                  {/* Desktop Pagination */}
                  <TeamPagination 
                      currentPage={pagination.currentPage}
                      totalPages={pagination.totalPages}
                      totalItems={pagination.totalItems}
                      onPageChange={pagination.setCurrentPage}
                  />
                </div>
              </>
            ) : (
              <InternManagementView {...internData} />
            )}
          </motion.div>
        </AnimatePresence>

        {/* Modals */}
        <MemberDetailModal
            isOpen={!!selectedMember}
            onClose={() => setSelectedMember(null)}
            user={selectedMember}
            canAuditHp={canAuditHp}
            onOpenHpAudit={(targetUser) => {
                setSelectedMember(null);
                setHpAuditTargetUserId(targetUser.id);
                setIsHpAuditOpen(true);
            }}
        />

        {canAuditHp && (
            <TeamHpPenaltyAuditModal
                isOpen={isHpAuditOpen}
                onClose={() => {
                    setIsHpAuditOpen(false);
                    setHpAuditTargetUserId(null);
                }}
                users={users}
                initialUserId={hpAuditTargetUserId}
            />
        )}


        {isAdmin && currentUser && (
            <MemberManagementModal 
                isOpen={isManageModalOpen}
                onClose={() => setIsManageModalOpen(false)}
                users={users}
                currentUser={currentUser}
                masterOptions={masterOptions} // Pass masterOptions here
                tasks={tasks} // Pass tasks to show workload
                onToggleStatus={(uid, status) => handleAction('TOGGLE_STATUS', uid, status)}
                onRemoveMember={(uid) => handleAction('REMOVE', uid)}
                onUpdateMember={updateMember}
                onAdjustStats={onAdjustStats}
            />
        )}


        {/* WORKLOAD MODAL */}
        {currentUser && (
            <MyWorkloadModal 
                users={users}            // 👈 เพิ่มบรรทัดนี้
                isOpen={isWorkloadModalOpen}
                onClose={() => setIsWorkloadModalOpen(false)}
                tasks={tasks}
                currentUser={currentUser}
                channels={channels}
                onOpenTask={onEditTask}
                onOpenHistory={() => {
                    setIsWorkloadModalOpen(false);
                    setIsWorkHistoryOpen(true);
                }}
            />
        )}

        {/* WORK HISTORY MODAL */}
        {currentUser && (
            <WorkHistoryModal
                isOpen={isWorkHistoryOpen}
                onClose={() => setIsWorkHistoryOpen(false)}
                currentUser={currentUser}
                channels={channels}
                onOpenTask={onEditTask}
            />
        )}

        {/* REWARD SHOP MODAL */}
        <RewardShop 
            isOpen={isShopOpen}
            rewards={rewards} 
            userPoints={currentUser?.availablePoints || 0}
            userRedemptions={userRedemptions}
            onRedeem={redeemReward}
            onUseReward={useReward}
            onClose={() => setIsShopOpen(false)}
            onOpenHistory={() => { setIsHistoryOpen(true); fetchAllRedemptions(); }}
        />

        {/* REWARD HISTORY MODAL */}
        <RewardHistory 
            isOpen={isHistoryOpen}
            redemptions={allRedemptions.filter(r => isAdmin || r.userId === currentUser?.id)} 
            onClose={() => setIsHistoryOpen(false)} 
            isAdmin={isAdmin}
            onUpdateStatus={adminUpdateRedemption}
        />

        {/* RANDOMIZER MODAL */}
        <RandomizerModal 
            isOpen={isRandomizerOpen}
            onClose={() => setIsRandomizerOpen(false)}
            users={users}
            currentUser={currentUser}
        />

        {/* RIGHT-CLICK TASK CONTEXT MENU DROPDOWN */}
        <TeamTaskContextMenu
          menuState={taskContextMenu}
          onClose={() => setTaskContextMenu(null)}
          onEdit={(task) => onEditTask({ ...task, _openInEditMode: true } as Task, 'EDIT')}
          onDuplicate={handleContextDuplicate}
          onDelete={handleContextDelete}
        />

        {/* ALT + DRAG / RIGHT-CLICK TASK DUPLICATE MODAL */}
        <TeamTaskDuplicateModal
          isOpen={!!duplicateRequest}
          request={duplicateRequest}
          users={users}
          channels={channels}
          masterOptions={masterOptions}
          onClose={() => setDuplicateRequest(null)}
          onConfirm={async (duplicatedTask) => {
            if (onMoveTask) {
              await onMoveTask(duplicatedTask);
            }
          }}
        />

        {/* TRIBUNAL REPORT MODAL */}
        <React.Suspense fallback={null}>
          <TribunalReportModal 
            isOpen={isReportModalOpen}
            onClose={() => setIsReportModalOpen(false)}
            currentUser={currentUser}
          />
        </React.Suspense>
      </div>
    </AppBackground>
  );
};

export default TeamView;
