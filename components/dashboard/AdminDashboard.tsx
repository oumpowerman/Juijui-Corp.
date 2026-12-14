
import React, { useState, useEffect, useMemo } from 'react';
import { motion, Variants } from 'framer-motion';
import { Task, Channel, User, MasterOption, ViewMode } from '../../types';
import TaskCategoryModal from '../TaskCategoryModal';
import { useDashboardStats } from '../../hooks/useDashboardStats';
import WorkloadModal from '../workload/WorkloadModal';
import AppBackground from '../common/AppBackground';
import { supabase } from '../../lib/supabase';

let cachedAdminSeason: 'season-summer' | 'season-rain' | 'season-snow' | 'season-autumn' | null = null;
let isAdminSeasonFetched = false;

// Import Sub-components
import DashboardHeader from './admin/DashboardHeader';
import StatCardsGrid from './admin/StatCardsGrid';
import UrgentTasksWidget from './admin/UrgentTasksWidget';
import WorkloadChart from './admin/WorkloadChart';
import DutyRosterWidget from './admin/DutyRosterWidget';
import AttendanceComparisonWidget from './admin/AttendanceComparisonWidget';
import AdminDeadlineRequests from '../admin/AdminDeadlineRequests';
import TribunalReviewWidget from './admin/TribunalReviewWidget';
import PendingSubmissionsAlertWidget from './admin/PendingSubmissionsAlertWidget';

interface DashboardProps {
  tasks: Task[];
  channels: Channel[];
  users: User[];
  currentUser: User;
  onEditTask: (task: Task) => void;
  onNavigateToCalendar: () => void;
  onNavigate?: (view: ViewMode) => void;
  onOpenSettings: () => void;
  onOpenNotifications?: () => void;
  unreadCount?: number;
  onEditProfile: () => void;
  masterOptions?: MasterOption[];
  onRefreshMasterData?: () => Promise<void>;
  onFetchAllData?: () => void;
  isFetching?: boolean;
}

const AdminDashboard: React.FC<DashboardProps> = ({ 
    tasks, 
    channels, 
    users, 
    currentUser, 
    onEditTask, 
    onNavigateToCalendar, 
    onNavigate,
    onOpenSettings,
    onOpenNotifications,
    unreadCount = 0,
    masterOptions = []
}) => {
  
  const getCurrentSeason = () => {
      const month = new Date().getMonth();
      if (month >= 2 && month <= 4) return 'season-summer';
      if (month >= 5 && month <= 9) return 'season-rain';
      if (month >= 10 && month <= 11) return 'season-autumn';
      return 'season-snow';
  };

  const [currentSeason, setCurrentSeason] = useState<'season-summer' | 'season-rain' | 'season-snow' | 'season-autumn'>(() => {
    if (cachedAdminSeason) return cachedAdminSeason;
    const local = localStorage.getItem('admin_dashboard_season');
    if (local) return local as any;
    return getCurrentSeason();
  });

  useEffect(() => {
    if (!currentUser?.id) return;
    if (isAdminSeasonFetched) {
      if (cachedAdminSeason) setCurrentSeason(cachedAdminSeason);
      return;
    }

    const loadSeasonFromDB = async () => {
      try {
        const { data, error } = await supabase
          .from('user_background_settings')
          .select('admin_dashboard_season')
          .eq('user_id', currentUser.id)
          .maybeSingle();

        if (error) throw error;

        if (data && data.admin_dashboard_season) {
          const season = data.admin_dashboard_season as any;
          setCurrentSeason(season);
          localStorage.setItem('admin_dashboard_season', season);
          cachedAdminSeason = season;
        }
        isAdminSeasonFetched = true;
      } catch (err) {
        console.error('Error loading season background from database:', err);
      }
    };

    loadSeasonFromDB();
  }, [currentUser?.id]);

  const handleSeasonChange = async (season: 'season-summer' | 'season-rain' | 'season-snow' | 'season-autumn') => {
    setCurrentSeason(season);
    localStorage.setItem('admin_dashboard_season', season);
    cachedAdminSeason = season;
    isAdminSeasonFetched = true;

    if (!currentUser?.id) return;

    try {
      await supabase
        .from('user_background_settings')
        .upsert({
          user_id: currentUser.id,
          admin_dashboard_season: season,
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id' });
    } catch (err) {
      console.error('Error saving season background to database:', err);
    }
  };

  const {
      timeRange, setTimeRange,
      customDays, setCustomDays,
      viewScope, setViewScope,
      configLoading,
      currentTheme,
      cardStats,
      chartData,
      progressPercentage,
      getTimeRangeLabel,
      attendanceToday,
      attendanceYesterday
  } = useDashboardStats(tasks, currentUser);

  const [modalOpen, setModalOpen] = useState(false);
  const [isWorkloadOpen, setIsWorkloadOpen] = useState(false);
  const [modalTitle, setModalTitle] = useState('');
  const [activeStatId, setActiveStatId] = useState<string | null>(null);
  const [fallbackModalTasks, setFallbackModalTasks] = useState<Task[]>([]);
  const [modalTheme, setModalTheme] = useState('blue');

  const handleCardClick = (title: string, clickedTasks: Task[], theme: string, statId?: string) => {
    setModalTitle(title);
    setActiveStatId(statId || null);
    setFallbackModalTasks(clickedTasks);
    setModalTheme(theme);
    setModalOpen(true);
  };

  const liveModalTasks = useMemo(() => {
    if (!modalOpen) return [];
    const sourceTasks = activeStatId
      ? (cardStats.find((s: any) => s.id === activeStatId)?.tasks || [])
      : fallbackModalTasks;
    return [...sourceTasks].sort((a, b) => {
      const timeA = a.endDate ? new Date(a.endDate).getTime() : 0;
      const timeB = b.endDate ? new Date(b.endDate).getTime() : 0;
      return timeA - timeB;
    });
  }, [modalOpen, activeStatId, cardStats, fallbackModalTasks]);

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.05,
        delayChildren: 0.03
      }
    }
  };

  const itemVariants: Variants = {
    hidden: { y: 16, opacity: 0 },
    visible: {
      y: 0,
      opacity: 1,
      transition: { type: 'spring', stiffness: 140, damping: 16 }
    }
  };

  return (
    <AppBackground 
      theme={currentSeason} 
      pattern="dots" 
      className="p-4 md:p-8 min-h-screen"
    >
      <motion.div 
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="pb-24 relative"
      >
        {/* 1. Header Section */}
        <motion.div variants={itemVariants} className="mb-8">
          <DashboardHeader 
              currentUser={currentUser}
              currentThemeName={currentTheme.name}
              timeRange={timeRange}
              setTimeRange={setTimeRange}
              customDays={customDays}
              setCustomDays={setCustomDays}
              viewScope={viewScope}
              setViewScope={setViewScope}
              onOpenSettings={onOpenSettings}
              onOpenNotifications={onOpenNotifications} 
              unreadCount={unreadCount}
              getTimeRangeLabel={getTimeRangeLabel}
              onOpenWorkload={() => setIsWorkloadOpen(true)}
              currentSeason={currentSeason}
              onSeasonChange={handleSeasonChange}
          />
        </motion.div>

        {/* 1.5 Realtime Pending QC Submissions Strip (Auto-hides cleanly when 0 items) */}
        <PendingSubmissionsAlertWidget
          tasks={tasks}
          channels={channels}
          users={users}
          masterOptions={masterOptions}
          currentUser={currentUser}
          onEditTask={onEditTask}
          onNavigateToQualityGate={onNavigate ? () => onNavigate('QUALITY_GATE') : undefined}
        />

        {/* 2. Stats Grid (Themed) */}
        <motion.div variants={itemVariants} className="mb-8">
          <StatCardsGrid 
              stats={cardStats}
              loading={configLoading}
              currentTheme={currentTheme}
              onCardClick={handleCardClick}
              timeRangeLabel={getTimeRangeLabel()}
          />
        </motion.div>

        {/* 3. Main Grid Layout */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
          
          {/* Left Column: Urgent Tasks */}
          <motion.div variants={itemVariants} className="xl:col-span-2 space-y-8">
              <UrgentTasksWidget 
                  tasks={tasks}
                  channels={channels}
                  users={users}
                  masterOptions={masterOptions}
                  currentUser={currentUser}
                  viewScope={viewScope}
                  onEditTask={onEditTask}
                  onNavigateToCalendar={onNavigateToCalendar}
              />
          </motion.div>

          {/* Right Column: Widgets */}
          <div className="xl:col-span-1 space-y-8 flex flex-col">
            <motion.div variants={itemVariants} className="flex-shrink-0">
               <AdminDeadlineRequests currentUser={currentUser} users={users} tasks={tasks} />
            </motion.div>

            <motion.div variants={itemVariants} className="flex-shrink-0">
               <TribunalReviewWidget currentUser={currentUser} />
            </motion.div>

            <motion.div variants={itemVariants} className="flex-shrink-0">
               <AttendanceComparisonWidget 
                  todayStats={attendanceToday}
                  yesterdayStats={attendanceYesterday}
                  users={users}
               />
            </motion.div>

            <motion.div variants={itemVariants}>
              <WorkloadChart 
                  chartData={chartData}
                  progressPercentage={progressPercentage}
                  timeRangeLabel={getTimeRangeLabel()}
              />
            </motion.div>
            
            <motion.div variants={itemVariants}>
              <DutyRosterWidget users={users} />
            </motion.div>
          </div>
        </div>

        <TaskCategoryModal 
          isOpen={modalOpen}
          onClose={() => {
            setModalOpen(false);
            setActiveStatId(null);
          }}
          title={modalTitle}
          tasks={liveModalTasks}
          channels={channels}
          users={users}
          masterOptions={masterOptions}
          onEditTask={onEditTask}
          colorTheme={modalTheme}
        />

        <WorkloadModal 
          isOpen={isWorkloadOpen}
          onClose={() => setIsWorkloadOpen(false)}
          tasks={tasks}
          users={users}
          currentUser={currentUser}
          onOpenTask={onEditTask}
        />
      </motion.div>
    </AppBackground>
  );
};

export default AdminDashboard;