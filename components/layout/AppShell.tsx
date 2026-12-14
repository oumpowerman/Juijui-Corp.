
import React, { useState, useMemo } from 'react';
import Sidebar from '../Sidebar';
import MobileNavigation from '../MobileNavigation';
import ConnectionStatus from '../ConnectionStatus';
import { User, ViewMode, TaskType } from '../../types';
import { useMasterDataContext } from '../../context/MasterDataContext';
import { useToast } from '../../context/ToastContext';
import { PasscodeModal } from '../sidebar/PasscodeModal';
import { SidebarControlCenterModal } from '../sidebar/SidebarControlCenterModal';
import { SubscriptionGateOverlay } from '../organization/SubscriptionGateOverlay';

interface AppShellProps {
    currentUser: User;
    currentView: ViewMode;
    onNavigate: (view: ViewMode) => void;
    onLogout: () => void | Promise<void>;
    onEditProfile: () => void;
    onAddTask: (type?: TaskType) => void;
    onOpenTask: (task: any) => void;
    chatUnreadCount: number;
    systemUnreadCount: number;
    isNotificationOpen: boolean;
    onToggleNotification: () => void;
    tasks: any[];
    allUsers: User[];
    children: React.ReactNode;
    onOpenChatAssistant?: () => void;
}

const AppShell: React.FC<AppShellProps> = ({ 
    currentUser, 
    currentView, 
    onNavigate, 
    onLogout, 
    onEditProfile, 
    onAddTask, 
    onOpenTask,
    chatUnreadCount,
    systemUnreadCount,
    isNotificationOpen,
    onToggleNotification,
    tasks,
    allUsers,
    children,
    onOpenChatAssistant
}) => {
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);

    const { masterOptions, addMasterOption, updateMasterOption } = useMasterDataContext();
    const { showToast } = useToast();
    const [showPasscodeModal, setShowPasscodeModal] = useState(false);
    const [showControlCenter, setShowControlCenter] = useState(false);

    const activeViews = useMemo(() => {
        const config = masterOptions.find(o => o.type === 'SIDEBAR_CONFIG' && o.key === 'ACTIVE_MENUS');
        if (!config) return null;
        try {
            return JSON.parse(config.label) as string[];
        } catch (e) {
            console.error("Failed to parse sidebar config", e);
            return null;
        }
    }, [masterOptions]);

    const handleSaveConfig = async (selectedMenus: string[]) => {
        try {
            const existingConfig = masterOptions.find(o => o.type === 'SIDEBAR_CONFIG' && o.key === 'ACTIVE_MENUS');
            const payloadLabel = JSON.stringify(selectedMenus);
            
            let success = false;
            if (existingConfig) {
                success = await updateMasterOption({
                    ...existingConfig,
                    label: payloadLabel
                });
            } else {
                success = await addMasterOption({
                    type: 'SIDEBAR_CONFIG',
                    key: 'ACTIVE_MENUS',
                    label: payloadLabel,
                    color: '',
                    sortOrder: 1,
                    isActive: true
                });
            }
            if (success) {
                showToast('บันทึกการตั้งค่าเมนู Sidebar เรียบร้อยแล้ว! ✨', 'success');
                setShowControlCenter(false);
            }
        } catch (error: any) {
            console.error("Failed to save sidebar config", error);
            showToast('ไม่สามารถบันทึกข้อมูลได้: ' + error.message, 'error');
        }
    };

    const isEdgeToEdgeView = [
        'DASHBOARD', 'QUALITY_GATE', 'GOALS', 'SCRIPT_HUB', 'CHECKLIST', 'COMPANY_CHECKLIST', 'ContentStock',
        'ANALYTICS', 'FINANCE', 'ATTENDANCE', 'DUTY', 'NEXUS', 'WIKI',
        'CALENDAR', 'PROJECT_CALENDAR', 'WEEKLY', 'TEAM', 'FEEDBACK', 'ASSETS', 'CHANNELS', 'MASTER_DATA', 'SYSTEM_GUIDE', 'CHAT'
    ].includes(currentView);
    
    // Theme sync listener
    const [activeBgTheme, setActiveBgTheme] = useState<string>(() => {
        if (typeof window !== 'undefined' && (window as any).__activeBackgroundTheme) {
            return (window as any).__activeBackgroundTheme;
        }
        const savedChannelTheme = typeof window !== 'undefined' ? localStorage.getItem('channel_social_theme') : null;
        if (savedChannelTheme) return savedChannelTheme;
        return 'creator-vibrant';
    });

    React.useEffect(() => {
        const handleBgChange = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            if (detail && detail.theme) {
                setActiveBgTheme(detail.theme);
            }
        };
        window.addEventListener('app-background-changed', handleBgChange);
        return () => {
            window.removeEventListener('app-background-changed', handleBgChange);
        };
    }, []);

    // Dark theme mapping
    const isDarkTheme = currentView === 'QUALITY_GATE' || currentView === 'GOALS' || (currentView === 'CHANNELS' && activeBgTheme === 'midnight-studio');

    return (
        <div className={`flex h-[100dvh] w-full max-w-full overflow-hidden font-sans transition-colors duration-500 ${
            isDarkTheme 
                ? 'bg-[#0B0F19] text-white' 
                : currentView === 'CHANNELS' && activeBgTheme === 'creator-vibrant'
                    ? 'bg-[#FAF9F6] text-gray-900'
                    : currentView === 'CHANNELS' && activeBgTheme === 'pastel-engagement'
                        ? 'bg-[#F8FAFC] text-gray-900'
                        : 'bg-[#f8fafc] text-gray-900'
        }`}>
            <ConnectionStatus />
            
            {/* Desktop Sidebar */}
            <Sidebar 
                currentUser={currentUser}
                currentView={currentView}
                onNavigate={onNavigate}
                onLogout={onLogout}
                onEditProfile={onEditProfile}
                onAddTask={() => onAddTask()}
                unreadChatCount={chatUnreadCount}
                systemUnreadCount={systemUnreadCount} // Added
                isCollapsed={isSidebarCollapsed}
                onToggleCollapse={setIsSidebarCollapsed}
                onLogoTrigger={() => setShowPasscodeModal(true)}
            />

            {/* Main Content Area */}
            <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
                <div id="app-shell-bg-portal" className="fixed inset-0 pointer-events-none z-0 overflow-hidden" />
                <SubscriptionGateOverlay />
                <div className={`relative z-10 flex-1 min-h-0 min-w-0 ${currentView === 'CHAT' ? 'p-0 overflow-hidden flex flex-col' : isEdgeToEdgeView ? 'p-0 overflow-y-auto overflow-x-hidden flex flex-col scrollbar-hide' : 'p-4 md:p-6 pb-24 lg:pb-6 overflow-y-auto overflow-x-hidden scrollbar-hide'}`}>
                    {children}
                </div>
            </main>

            {/* Mobile Navigation */}
            <MobileNavigation 
                currentUser={currentUser}
                currentView={currentView}
                onNavigate={onNavigate}
                onAddTask={onAddTask}
                onLogout={onLogout}
                onEditProfile={onEditProfile}
                onOpenTask={onOpenTask}
                unreadChatCount={chatUnreadCount}
                tasks={tasks}
                users={allUsers}
                onOpenChatAssistant={onOpenChatAssistant}
            />

            {/* Developer Passcode Modal */}
            <PasscodeModal
                isOpen={showPasscodeModal}
                onClose={() => setShowPasscodeModal(false)}
                onSuccess={() => {
                    setShowPasscodeModal(false);
                    setShowControlCenter(true);
                }}
            />

            {/* Sidebar Control Center Modal */}
            <SidebarControlCenterModal
                isOpen={showControlCenter}
                onClose={() => setShowControlCenter(false)}
                activeViews={activeViews}
                onSave={handleSaveConfig}
            />
        </div>
    );
};

export default AppShell;
