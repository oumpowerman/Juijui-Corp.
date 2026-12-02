
import React, { useRef, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Settings, X, CheckSquare, Zap, Users, Info } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { AppNotification, Task, ViewMode } from '../types';
import { useGlobalDialog } from '../context/GlobalDialogContext';
import { LeaveRequest } from '../types/attendance';
import NotificationList, { NotificationTab } from './notification/NotificationList';

interface NotificationPopoverProps {
    isOpen: boolean;
    onClose: () => void;
    notifications: AppNotification[];
    tasks: Task[];
    onOpenTask: (taskOrId: Task | string, currentViewMode?: string) => void;
    onOpenReview?: (taskId: string) => void;
    onOpenSettings: () => void;
    onDismiss?: (id: string) => void;
    onMarkRead?: (id: string) => void;
    onMarkAllRead?: () => void;
    onNavigate: (view: ViewMode, queryParams?: Record<string, string>) => void; 
    onViewDetail?: (notification: AppNotification) => void;
    onApproveLeave?: (
        request: LeaveRequest, 
        customOtHours?: number, 
        customStartTime?: string, 
        customEndTime?: string
    ) => Promise<void>;
    onRejectLeave?: (id: string, reason: string) => Promise<void>;
    leaveRequests?: LeaveRequest[];
}

const NotificationPopover: React.FC<NotificationPopoverProps> = ({ 
    isOpen, onClose, notifications, tasks, onOpenTask, onOpenReview, onOpenSettings, onDismiss, onMarkRead, onMarkAllRead, onNavigate, onViewDetail,
    onApproveLeave, onRejectLeave, leaveRequests = []
}) => {
    const { showAlert } = useGlobalDialog();
    const [activeTab, setActiveTab] = useState<NotificationTab>('ALL');
    const contentRef = useRef<HTMLDivElement>(null);

    // Close on backdrop click
    const handleBackdropClick = (e: React.MouseEvent) => {
        if (e.target === e.currentTarget) {
            onClose();
        }
    };

    const handleItemClick = (notification: AppNotification) => {
        // 1. Mark notification as read immediately
        if (onMarkRead && notification.id) {
            onMarkRead(notification.id);
        }

        // 1.5 Deleted Task Audit Snapshot -> open detail modal directly (avoid dead task links)
        if (notification.type === 'TASK_DELETED') {
            if (onViewDetail) {
                onViewDetail(notification);
            }
            onClose();
            return;
        }

        const notifId = notification.id || '';
        const actionLink = notification.actionLink || '';
        const title = notification.title || '';
        const message = notification.message || '';

        // Helper to extract related request/task UUID
        let rawId = notification.relatedId || notification.related_id || notification.metadata?.request_id || '';
        if (!rawId && notifId.startsWith('leave_')) {
            rawId = notifId.replace('leave_', '');
        } else if (!rawId && notifId.startsWith('ot_')) {
            rawId = notifId.replace('ot_', '');
        } else if (!rawId && notifId.startsWith('deadline_')) {
            rawId = notification.taskId || notifId.replace('deadline_', '');
        } else if (!rawId && (notifId.startsWith('overdue_') || notifId.startsWith('upcoming_'))) {
            rawId = notification.taskId || notifId.replace(/^(overdue_|upcoming_)/, '').split('_')[0];
        } else if (!rawId && notification.taskId) {
            rawId = notification.taskId;
        }

        // 2. Attendance / Leave / OT Requests & Approvals
        const isAttendanceNotif =
            actionLink === 'ATTENDANCE' ||
            actionLink === 'ADMIN_APPROVALS' ||
            actionLink === 'LEAVE' ||
            notifId.startsWith('leave_') ||
            notifId.startsWith('ot_') ||
            (notification.type === 'APPROVAL_REQ' && (!actionLink || actionLink === 'ATTENDANCE' || actionLink === 'ADMIN_APPROVALS' || actionLink === 'LEAVE'));

        if (isAttendanceNotif) {
            const isApproval =
                notification.type === 'APPROVAL_REQ' ||
                actionLink === 'ADMIN_APPROVALS' ||
                notifId.startsWith('leave_') ||
                notifId.startsWith('ot_');
            if (isApproval) {
                onNavigate('ATTENDANCE', rawId ? { tab: 'APPROVALS', highlightReqId: rawId } : { tab: 'APPROVALS' });
            } else if (rawId) {
                onNavigate('ATTENDANCE', { tab: 'HISTORY', highlightReqId: rawId });
            } else if (actionLink === 'LEAVE') {
                onNavigate('ATTENDANCE', { tab: 'HISTORY' });
            } else {
                onNavigate('ATTENDANCE');
            }
            onClose();
            return;
        }

        // 3. Company Checklist
        if (actionLink === 'COMPANY_CHECKLIST') {
            const presetId = notification.relatedId || notification.metadata?.checklistId || rawId || '';
            onNavigate('COMPANY_CHECKLIST', presetId ? { presetId } : undefined);
            onClose();
            return;
        }

        // 4. Duty Swap / Duty Alerts
        if (actionLink === 'DUTY') {
            const swapId = notification.relatedId || notification.related_id || notification.metadata?.swapId || '';
            const isSwapNotif = Boolean(swapId || notification.type === 'APPROVAL_REQ' || notification.metadata?.isSwap);
            onNavigate(
                'DUTY',
                isSwapNotif
                    ? (swapId ? { expandSwap: '1', swapId } : { expandSwap: '1' })
                    : undefined
            );
            onClose();
            return;
        }

        // 5. Goals & Goal Deadline Requests
        if (actionLink === 'GOALS') {
            const goalId = notification.relatedId || notification.related_id || notification.metadata?.goalId || '';
            onNavigate('GOALS', goalId ? { goalId } : undefined);
            onClose();
            return;
        }

        // 6. Finance / Payroll
        if (actionLink === 'FINANCE' || title.includes('เงินเดือน')) {
            onNavigate('FINANCE');
            onClose();
            return;
        }

        // 7. Team Chat
        if (actionLink === 'TEAM_CHAT' || actionLink === 'CHAT') {
            onNavigate('CHAT');
            onClose();
            return;
        }

        // 8. Feedback
        if (actionLink === 'FEEDBACK') {
            onNavigate('FEEDBACK');
            onClose();
            return;
        }

        // 9. Meetings
        if (actionLink === 'MEETING' || actionLink === 'MEETINGS') {
            const meetingId = notification.relatedId || notification.related_id || notification.metadata?.meetingId || '';
            onNavigate('MEETINGS', meetingId ? { meetingId } : undefined);
            onClose();
            return;
        }

        const desiredTaskTab: string | undefined =
            notification.metadata?.taskTab ||
            (notification.metadata?.isRevisionAlert ||
            notification.metadata?.action === 'REVISE' ||
            (notification.type === 'REVIEW' && (title.includes('ส่งแก้') || title.includes('ตีกลับ')))
                ? 'HISTORY'
                : undefined);

        // 10. Content Stock
        if (actionLink === 'ContentStock' || actionLink === 'STOCK') {
            onNavigate(
                'ContentStock',
                rawId ? (desiredTaskTab ? { openTaskId: rawId, taskTab: desiredTaskTab } : { openTaskId: rawId }) : undefined
            );
            if (rawId) {
                const existingTask = tasks.find(t => t.id === rawId);
                onOpenTask(existingTask || rawId, desiredTaskTab);
            }
            onClose();
            return;
        }

        // 11. Quality Gate -> Open Quick Review Modal instead of TaskModal
        if (actionLink === 'QUALITY_GATE') {
            onNavigate('QUALITY_GATE', rawId ? { reviewTaskId: rawId } : undefined);
            if (rawId && onOpenReview) {
                onOpenReview(rawId);
            }
            onClose();
            return;
        }

        // 12. Admin Dashboard / Dashboard (e.g. Deadline Request or Task Assigned / Revision Alert)
        if (actionLink === 'ADMIN_DASHBOARD' || actionLink === 'DASHBOARD') {
            onNavigate(
                'DASHBOARD',
                rawId ? (desiredTaskTab ? { openTaskId: rawId, taskTab: desiredTaskTab } : { openTaskId: rawId }) : undefined
            );
            if (rawId) {
                const existingTask = tasks.find(t => t.id === rawId);
                onOpenTask(existingTask || rawId, desiredTaskTab);
            }
            onClose();
            return;
        }

        // 13. Calendar
        if (actionLink === 'CALENDAR') {
            onNavigate(
                'CALENDAR',
                rawId ? (desiredTaskTab ? { openTaskId: rawId, taskTab: desiredTaskTab } : { openTaskId: rawId }) : undefined
            );
            if (rawId) {
                const existingTask = tasks.find(t => t.id === rawId);
                onOpenTask(existingTask || rawId, desiredTaskTab);
            }
            onClose();
            return;
        }

        // 14. Game Penalty / Reward Notifications
        if (notification.type === 'GAME_PENALTY' || notification.type === 'GAME_REWARD' || notifId.startsWith('game_')) {
            if (title.includes('เวร') || message.includes('เวร')) {
                onNavigate('DUTY');
            } else if (title.includes('ตอกบัตร') || title.includes('ขาดงาน') || title.includes('กลับก่อนเวลา') || message.includes('เข้างานสาย')) {
                onNavigate('ATTENDANCE', { tab: 'HISTORY' });
            } else if (rawId) {
                const existingTask = tasks.find(t => t.id === rawId);
                onOpenTask(existingTask || rawId, desiredTaskTab);
            } else if (title.includes('ส่งงานล่าช้า')) {
                onNavigate('CALENDAR');
            } else {
                onNavigate('DASHBOARD');
            }
            onClose();
            return;
        }

        // 15. Any notification with a taskId / relatedId (e.g. Overdue / Upcoming / Task Alert)
        if (rawId) {
            const existingTask = tasks.find(t => t.id === rawId);
            onOpenTask(existingTask || rawId, desiredTaskTab);
            onClose();
            return;
        }

        // 16. Fallback module navigation
        if (actionLink) {
            onNavigate(actionLink as ViewMode);
        } else {
            onNavigate('DASHBOARD');
        }
        onClose();
    };
    
    const [isActionLoading, setIsActionLoading] = useState<string | null>(null);

    const handleAction = async (id: string, action: 'APPROVE' | 'REJECT') => {
        // Optimistic UI: Dismiss immediately for snappiness
        if (onDismiss) onDismiss(id);
        
        setIsActionLoading(id);

        if (id.startsWith('leave_')) {
            const leaveId = id.replace('leave_', '');
            const request = leaveRequests.find(r => r.id === leaveId);
            
            try {
                if (action === 'APPROVE') {
                    if (request && onApproveLeave) {
                        await onApproveLeave(request);
                    }
                } else {
                    if (onRejectLeave) {
                        await onRejectLeave(leaveId, 'Rejected via notification');
                    }
                }
            } catch (err) {
                console.error("Action failed:", err);
            } finally {
                setIsActionLoading(null);
            }
        } else {
            setIsActionLoading(null);
            await showAlert(`${action} Notification ${id} (Mock Action)`);
        }
    };

    const portalRoot = document.getElementById('portal-root') || document.body;

    // Calc Counts for Badges
    const urgentCount = notifications.filter(n => (n.type === 'OVERDUE' || n.type === 'GAME_PENALTY' || n.type === 'TASK_DELETED' || n.actionLink === 'COMPANY_CHECKLIST') && !n.isRead).length;
    const peopleCount = notifications.filter(n => (n.type === 'APPROVAL_REQ') && !n.isRead).length;

    return createPortal(
        <AnimatePresence>
            {isOpen && (
                <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
                    onClick={handleBackdropClick}
                >
                    <motion.div 
                        ref={contentRef}
                        initial={{ opacity: 0, scale: 0.95, y: 15 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 15 }}
                        transition={{ type: 'spring', duration: 0.4, bounce: 0.1 }}
                        className="bg-white w-full max-w-lg h-[80vh] sm:h-[650px] max-h-[85vh] rounded-[2rem] sm:rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col border-4 border-white ring-1 ring-gray-200"
                    >
                        {/* Header */}
                        <div className="px-6 py-5 border-b border-gray-100 bg-white flex justify-between items-center shrink-0 z-20 relative">
                            <div className="flex items-center gap-3">
                                <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-2.5 rounded-xl text-white shadow-lg shadow-indigo-200">
                                    <Bell className="w-6 h-6" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-gray-800 text-lg tracking-tight">การแจ้งเตือน</h3>
                                    <p className="text-sm text-gray-400 font-medium flex items-center gap-1">
                                        {notifications.filter(n => !n.isRead).length} เรื่องใหม่
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-1">
                                {notifications.length > 0 && onMarkAllRead && (
                                     <button 
                                        onClick={onMarkAllRead}
                                        className="p-2 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-xl transition-all"
                                        title="อ่านทั้งหมด"
                                     >
                                         <CheckSquare className="w-5 h-5" />
                                     </button>
                                )}
                                <button 
                                    onClick={() => { onOpenSettings(); onClose(); }}
                                    className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all"
                                >
                                    <Settings className="w-5 h-5" />
                                </button>
                                <button 
                                    onClick={onClose}
                                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all ml-1"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        {/* Tabs */}
                        <div className="px-6 pt-2 pb-2 bg-white flex gap-2 border-b border-gray-100 shrink-0 z-10 overflow-x-auto scrollbar-hide">
                            <button 
                                onClick={() => setActiveTab('ALL')}
                                className={`relative px-4 py-2 rounded-xl text-xs font-semibold transition-colors duration-200 border ${
                                    activeTab === 'ALL' 
                                        ? 'text-white border-transparent' 
                                        : 'text-gray-500 border-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                <span className="relative z-10">ทั้งหมด</span>
                                {activeTab === 'ALL' && (
                                    <motion.div 
                                        layoutId="activeTabBg"
                                        className="absolute inset-0 bg-gray-800 rounded-xl"
                                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                    />
                                )}
                            </button>
                            <button 
                                onClick={() => setActiveTab('URGENT')}
                                className={`relative px-4 py-2 rounded-xl text-xs font-semibold transition-colors duration-200 border flex items-center gap-1 ${
                                    activeTab === 'URGENT' 
                                        ? 'text-white border-transparent' 
                                        : 'text-gray-500 border-gray-200 hover:bg-red-50 hover:text-red-500'
                                }`}
                            >
                                <Zap className="w-3 h-3 relative z-10" />
                                <span className="relative z-10">ด่วน</span>
                                {urgentCount > 0 && (
                                    <span className={`relative z-10 text-[9px] px-1.5 rounded-full transition-colors duration-200 ${activeTab === 'URGENT' ? 'bg-white text-red-500' : 'bg-red-500 text-white'}`}>
                                        {urgentCount}
                                    </span>
                                )}
                                {activeTab === 'URGENT' && (
                                    <motion.div 
                                        layoutId="activeTabBg"
                                        className="absolute inset-0 bg-red-500 rounded-xl"
                                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                    />
                                )}
                            </button>
                            <button 
                                onClick={() => setActiveTab('PEOPLE')}
                                className={`relative px-4 py-2 rounded-xl text-xs font-semibold transition-colors duration-200 border flex items-center gap-1 ${
                                    activeTab === 'PEOPLE' 
                                        ? 'text-white border-transparent' 
                                        : 'text-gray-500 border-gray-200 hover:bg-green-50 hover:text-green-500'
                                }`}
                            >
                                <Users className="w-3 h-3 relative z-10" />
                                <span className="relative z-10">คน</span>
                                {peopleCount > 0 && (
                                    <span className={`relative z-10 text-[9px] px-1.5 rounded-full transition-colors duration-200 ${activeTab === 'PEOPLE' ? 'bg-white text-green-500' : 'bg-green-500 text-white'}`}>
                                        {peopleCount}
                                    </span>
                                )}
                                {activeTab === 'PEOPLE' && (
                                    <motion.div 
                                        layoutId="activeTabBg"
                                        className="absolute inset-0 bg-green-500 rounded-xl"
                                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                    />
                                )}
                            </button>
                             <button 
                                onClick={() => setActiveTab('SYSTEM')}
                                className={`relative px-4 py-2 rounded-xl text-xs font-semibold transition-colors duration-200 border flex items-center gap-1 ${
                                    activeTab === 'SYSTEM' 
                                        ? 'text-white border-transparent' 
                                        : 'text-gray-500 border-gray-200 hover:bg-blue-50 hover:text-blue-500'
                                }`}
                            >
                                <Info className="w-3 h-3 relative z-10" />
                                <span className="relative z-10">ระบบ</span>
                                {activeTab === 'SYSTEM' && (
                                    <motion.div 
                                        layoutId="activeTabBg"
                                        className="absolute inset-0 bg-blue-500 rounded-xl"
                                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                    />
                                )}
                            </button>
                        </div>

                        {/* List Area */}
                        <div className="flex-1 overflow-y-auto bg-gray-50/50 p-2 scrollbar-thin scrollbar-thumb-gray-200">
                            <NotificationList 
                                notifications={notifications}
                                activeTab={activeTab}
                                onItemClick={handleItemClick}
                                onDismiss={onDismiss || (() => {})}
                                onAction={handleAction}
                            />
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        portalRoot
    );
};

export default NotificationPopover;
