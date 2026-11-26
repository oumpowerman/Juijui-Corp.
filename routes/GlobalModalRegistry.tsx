import React, { Suspense, lazy } from 'react';
import { AnimatePresence } from 'framer-motion';
import { ViewMode, Task, LeaveRequest, User } from '../types';

import NegligenceLockModal from '../components/duty/NegligenceLockModal';
import DeathLockModal from '../components/gamification/DeathLockModal';
import ResurrectionModal from '../components/gamification/ResurrectionModal';
import NotificationPopover from '../components/NotificationPopover';
import { NotificationDetailModal } from '../components/notification/NotificationDetailModal';
import TaskModalSkeleton from '../components/task/TaskModalSkeleton';
import { lazyWithRetry } from '../lib/lazyWithRetry';

// --- LAZY LOAD MODALS ---
const TaskModal = lazyWithRetry(() => import('../components/TaskModal'), 'TaskModal');
const ProfileEditModal = lazyWithRetry(() => import('../components/ProfileEditModal'), 'ProfileEditModal');
const NotificationSettingsModal = lazyWithRetry(() => import('../components/NotificationSettingsModal'), 'NotificationSettingsModal');
const QuickReviewModal = lazyWithRetry(() => import('../components/quality-gate/QuickReviewModal'), 'QuickReviewModal');

interface GlobalModalRegistryProps {
  // Lock Notification States
  negligenceNotification: any;
  deathWarningNotification: any;
  resurrectionNotification: any;
  handleAcknowledgeLock: (notifId: string) => Promise<void>;
  handleForceLogout: () => Promise<void>;

  // Project/Task Modal
  isModalOpen: boolean;
  closeModal: () => void;
  handleSaveTask: (task: any) => void;
  handleDeleteTask: (taskId: string, taskType?: any) => Promise<boolean | void> | boolean | void;
  editingTask: any;
  selectedDate: any;
  channels: any[];
  activeUsers: any[];
  allUsers?: any[];
  lockedTaskType: any;
  masterOptions: any;
  currentUserProfile: any;
  tasks: Task[];
  handleOpenTaskById: (taskOrId: any) => void;
  taskStack: any[];
  initialViewMode: any;

  // Profile Edit Modal
  isProfileModalOpen: boolean;
  setIsProfileModalOpen: (open: boolean) => void;
  updateProfile: (profile: any) => Promise<any>;

  // Notification Settings Modal
  isNotifSettingsOpen: boolean;
  setIsNotifSettingsOpen: (open: boolean) => void;
  notificationSettings: any;
  updateNotificationSettings: (settings: any) => Promise<void> | void;

  // Notification Popover
  isNotificationOpen: boolean;
  handleCloseNotification: () => void;
  notifications: any[];
  dismissNotification: (id: string) => Promise<void>;
  markNotificationAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<any>;
  handleNavigate: (view: ViewMode, queryParams?: Record<string, string>) => void;
  approveRequest: (request: LeaveRequest) => Promise<void>;
  rejectRequest: (id: string, reason: string) => Promise<void>;
  leaveRequests: any[];

  // Notification Detail Modal
  activeDetailNotif: any;
  setActiveDetailNotif: (notif: any) => void;

  // Quick Review Modal (From Push / In-App Review Notifications)
  activeReviewTaskId?: string | null;
  onOpenReviewByTaskId?: (taskId: string) => void;
  onCloseQuickReview?: () => void;
}

export const GlobalModalRegistry: React.FC<GlobalModalRegistryProps> = ({
  negligenceNotification,
  deathWarningNotification,
  resurrectionNotification,
  handleAcknowledgeLock,
  handleForceLogout,

  isModalOpen,
  closeModal,
  handleSaveTask,
  handleDeleteTask,
  editingTask,
  selectedDate,
  channels,
  activeUsers,
  allUsers,
  lockedTaskType,
  masterOptions,
  currentUserProfile,
  tasks,
  handleOpenTaskById,
  taskStack,
  initialViewMode,

  isProfileModalOpen,
  setIsProfileModalOpen,
  updateProfile,

  isNotifSettingsOpen,
  setIsNotifSettingsOpen,
  notificationSettings,
  updateNotificationSettings,

  isNotificationOpen,
  handleCloseNotification,
  notifications,
  dismissNotification,
  markNotificationAsRead,
  markAllAsRead,
  handleNavigate,
  approveRequest,
  rejectRequest,
  leaveRequests,

  activeDetailNotif,
  setActiveDetailNotif,

  activeReviewTaskId,
  onOpenReviewByTaskId,
  onCloseQuickReview,
}) => {
  return (
    <>
      {/* --- SPECIAL LOCK MODAL --- */}
      <NegligenceLockModal
        notification={negligenceNotification}
        onAcknowledge={handleAcknowledgeLock}
      />

      <DeathLockModal
        notification={deathWarningNotification}
        onAcknowledge={handleAcknowledgeLock}
        onLogout={handleForceLogout}
      />

      <ResurrectionModal
        notification={resurrectionNotification}
        onAcknowledge={handleAcknowledgeLock}
      />

      {/* --- GLOBAL MODALS --- */}
      <Suspense fallback={<TaskModalSkeleton />}>
        <AnimatePresence mode="wait">
          {isModalOpen && (
            <TaskModal
              isOpen={isModalOpen}
              onClose={closeModal}
              onSave={handleSaveTask}
              onUpdate={handleSaveTask}
              onDelete={handleDeleteTask}
              initialData={editingTask}
              selectedDate={selectedDate}
              channels={channels}
              users={allUsers || activeUsers}
              lockedType={lockedTaskType}
              masterOptions={masterOptions}
              currentUser={currentUserProfile}
              projects={tasks.filter((t) => t.type === 'CONTENT')}
              onOpenTask={handleOpenTaskById}
              hasHistory={taskStack.length > 0}
              initialViewMode={initialViewMode}
            />
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {isProfileModalOpen && (
            <ProfileEditModal
              isOpen={isProfileModalOpen}
              onClose={() => setIsProfileModalOpen(false)}
              user={currentUserProfile}
              onSave={updateProfile}
            />
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {isNotifSettingsOpen && (
            <NotificationSettingsModal
              isOpen={isNotifSettingsOpen}
              onClose={() => setIsNotifSettingsOpen(false)}
              preferences={notificationSettings}
              onUpdate={updateNotificationSettings}
              user={currentUserProfile}
            />
          )}
        </AnimatePresence>

      </Suspense>

      <Suspense fallback={null}>
        {activeReviewTaskId && currentUserProfile && onCloseQuickReview && (
          <QuickReviewModal
            isOpen={Boolean(activeReviewTaskId)}
            taskId={activeReviewTaskId}
            onClose={onCloseQuickReview}
            onOpenFullTask={handleOpenTaskById}
            onGoToQualityGate={() => handleNavigate('QUALITY_GATE')}
            tasks={tasks}
            users={allUsers || activeUsers}
            channels={channels}
            masterOptions={masterOptions}
            currentUser={currentUserProfile}
          />
        )}
      </Suspense>

      <NotificationPopover
        isOpen={isNotificationOpen}
        onClose={handleCloseNotification}
        notifications={notifications}
        tasks={tasks}
        onOpenTask={handleOpenTaskById}
        onOpenReview={onOpenReviewByTaskId}
        onOpenSettings={() => setIsNotifSettingsOpen(true)}
        onDismiss={dismissNotification}
        onMarkRead={markNotificationAsRead}
        onMarkAllRead={markAllAsRead}
        onNavigate={handleNavigate}
        onViewDetail={setActiveDetailNotif}
        onApproveLeave={approveRequest}
        onRejectLeave={rejectRequest}
        leaveRequests={leaveRequests}
      />

      <NotificationDetailModal
        isOpen={activeDetailNotif !== null}
        notification={activeDetailNotif}
        tasks={tasks}
        onClose={() => setActiveDetailNotif(null)}
        onMarkRead={markNotificationAsRead}
        onNavigate={(view, params) => {
          handleNavigate(view, params);
          handleCloseNotification();
        }}
        onOpenTask={handleOpenTaskById}
        onOpenReview={onOpenReviewByTaskId}
      />
    </>
  );
};

export default GlobalModalRegistry;
