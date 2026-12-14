import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    AlertTriangle,
    FolderKanban,
    Layers,
    LayoutDashboard,
    Users,
    Wallet,
} from 'lucide-react';
import { Task, User } from '../../../types';
import {
    Project,
    ProjectExpense,
    ProjectExpenseType,
    ProjectFormInput,
    ProjectMember,
    ProjectMemberRole,
    ProjectPhase,
    ProjectPhaseStatus,
} from '../../../types/project';
import {
    getProjectColorPreset,
    PROJECT_HEALTH_META,
    PROJECT_STATUS_META,
} from '../../../constants/projectConstants';
import { isTaskCompleted } from '../../../constants';
import { computeProjectUrgencySummary } from '../../../utils/projectPortfolioUtils';
import BaseModal from '../../ui/BaseModal';
import { PROJECT_CAL_SPRING } from '../motion/projectCalendarMotion';
import WorkspaceOverviewTab from './workspace/WorkspaceOverviewTab';
import WorkspacePhasesTab, { computeShiftedTaskDates } from './workspace/WorkspacePhasesTab';
import WorkspaceTeamTab from './workspace/WorkspaceTeamTab';
import WorkspaceBudgetTab from './workspace/WorkspaceBudgetTab';

type WorkspaceTab = 'OVERVIEW' | 'PHASES' | 'TEAM' | 'BUDGET';

interface ProjectWorkspaceModalProps {
    isOpen: boolean;
    onClose: () => void;
    project: Project | null;
    projectTasks: Task[];
    users: User[];
    phases: ProjectPhase[];
    members: ProjectMember[];
    expenses: ProjectExpense[];
    isLoadingDetails: boolean;
    detailsError: string | null;
    isMissingEnterpriseTables: boolean;
    onRetryDetails: () => void;
    onUpdateProject: (projectId: string, partial: Partial<ProjectFormInput>) => Promise<boolean>;
    onEditProject: (project: Project) => void;
    onSaveAsTemplate: (
        project: Project,
        phases: ProjectPhase[],
        projectTasks: Task[]
    ) => Promise<void>;
    onAddPhase: (projectId: string, name: string, targetDate?: Date | null) => Promise<ProjectPhase | null>;
    onUpdatePhaseStatus: (phaseId: string, status: ProjectPhaseStatus) => Promise<void>;
    onDeletePhase: (phaseId: string) => Promise<void>;
    onUpsertMember: (projectId: string, userId: string, role: ProjectMemberRole) => Promise<void>;
    onRemoveMember: (memberId: string) => Promise<void>;
    onAddExpense: (input: {
        projectId: string;
        title: string;
        category: string;
        amount: number;
        expenseType: ProjectExpenseType;
        expenseDate: Date;
        vendorName?: string;
    }) => Promise<ProjectExpense | null>;
    onDeleteExpense: (expenseId: string) => Promise<void>;
    onQuickCreateTaskInPhase: (projectId: string, phaseId: string | null) => void;
    onSelectTask: (task: Task) => void;
    onSaveTask: (task: Task) => Promise<void> | void;
}

const TABS: readonly { key: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'OVERVIEW', label: 'ภาพรวม & ลิงก์', icon: LayoutDashboard },
    { key: 'PHASES', label: 'เฟสงาน & Pipeline', icon: Layers },
    { key: 'TEAM', label: 'ทีม & คู่ค้า', icon: Users },
    { key: 'BUDGET', label: 'งบประมาณ', icon: Wallet },
] as const;

export const ProjectWorkspaceModal: React.FC<ProjectWorkspaceModalProps> = ({
    isOpen,
    onClose,
    project,
    projectTasks,
    users,
    phases,
    members,
    expenses,
    isLoadingDetails,
    detailsError,
    isMissingEnterpriseTables,
    onRetryDetails,
    onUpdateProject,
    onEditProject,
    onSaveAsTemplate,
    onAddPhase,
    onUpdatePhaseStatus,
    onDeletePhase,
    onUpsertMember,
    onRemoveMember,
    onAddExpense,
    onDeleteExpense,
    onQuickCreateTaskInPhase,
    onSelectTask,
    onSaveTask,
}) => {
    const [activeTab, setActiveTab] = useState<WorkspaceTab>('OVERVIEW');
    const [isSavingTemplate, setIsSavingTemplate] = useState(false);

    useEffect(() => {
        if (project?.id) {
            setActiveTab('OVERVIEW');
        }
    }, [project?.id]);

    const urgency = useMemo(() => {
        if (!project) {
            return {
                score: 0,
                overdueCount: 0,
                urgentCount: 0,
                blockedCount: 0,
                totalTasks: 0,
                completedTasks: 0,
                progressPercent: 0,
                computedHealth: 'ON_TRACK' as const,
            };
        }
        return computeProjectUrgencySummary(project, projectTasks);
    }, [project, projectTasks]);

    if (!project) return null;

    const preset = getProjectColorPreset(project.color);
    const statusMeta = PROJECT_STATUS_META[project.status];
    const healthMeta = PROJECT_HEALTH_META[urgency.computedHealth];

    const handleSaveAsTemplate = async () => {
        setIsSavingTemplate(true);
        await onSaveAsTemplate(project, phases, projectTasks);
        setIsSavingTemplate(false);
    };

    const handleShiftTask = async (task: Task, predecessor: Task) => {
        const { startDate, endDate } = computeShiftedTaskDates(task, predecessor);
        await onSaveTask({
            ...task,
            startDate,
            endDate,
        });
    };

    const handleToggleTaskDone = async (task: Task) => {
        const nextStatus = isTaskCompleted(task.status as string) ? 'TODO' : 'DONE';
        await onSaveTask({
            ...task,
            status: nextStatus,
        });
    };

    return (
        <BaseModal
            isOpen={isOpen}
            onClose={onClose}
            size="4xl"
            tone="pastel"
            title={project.name}
            subtitle={`${project.code ? `[${project.code}] · ` : ''}${statusMeta.label} · ${healthMeta.label}`}
            headerIcon={
                project.thumbnailUrl ? (
                    <img
                        src={project.thumbnailUrl}
                        alt={project.name}
                        className="w-9 h-9 rounded-xl object-cover border border-pink-200/80"
                    />
                ) : (
                    <div
                        className={`w-9 h-9 rounded-xl ${preset.softBg} ${preset.softText} border ${preset.barBorder} flex items-center justify-center`}
                    >
                        <FolderKanban className="w-4 h-4" />
                    </div>
                )
            }
            headerActions={
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 tabular-nums mr-1">
                    <span className={`w-2 h-2 rounded-full ${healthMeta.dotClass}`} />
                    {urgency.progressPercent}%
                </span>
            }
            bodyClassName="px-4 sm:px-5 py-3.5 bg-rose-50/15"
            footer={
                <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-slate-400 truncate tabular-nums">
                        {projectTasks.length} งาน · {phases.length} เฟส · {members.length} สมาชิก
                    </span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl border border-pink-200 bg-white hover:bg-rose-50 text-slate-700 font-semibold transition-colors"
                    >
                        ปิดหน้าต่าง
                    </button>
                </div>
            }
        >
            <div className="space-y-3.5">
                {/* Optional migration notice */}
                {isMissingEnterpriseTables && (
                    <div className="px-3.5 py-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 text-xs text-amber-800 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                        <span>
                            ฐานข้อมูลยังไม่พบบางตารางย่อย (Phases / Members / Expenses) กรุณารัน Migration SQL ล่าสุดเพื่อบันทึกข้อมูลเฟสและงบประมาณถาวร
                        </span>
                    </div>
                )}

                {/* Navigation Tabs */}
                <div className="flex items-center gap-1 p-1 rounded-2xl border border-pink-100/90 bg-white overflow-x-auto ultra-slim-scroll">
                    {TABS.map((tab) => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setActiveTab(tab.key)}
                                className={`relative flex-1 min-w-[116px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap ${
                                    active ? 'text-rose-950' : 'text-slate-500 hover:text-slate-700'
                                }`}
                            >
                                {active && (
                                    <motion.span
                                        layoutId="project-workspace-tab-pill"
                                        transition={PROJECT_CAL_SPRING}
                                        className="absolute inset-0 rounded-xl bg-pink-100/85 border border-pink-200/80"
                                    />
                                )}
                                <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                                <span className="relative z-10">{tab.label}</span>
                            </button>
                        );
                    })}
                </div>

                {/* Tab Content */}
                <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                        key={activeTab}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.14 }}
                    >
                        {activeTab === 'OVERVIEW' && (
                            <WorkspaceOverviewTab
                                project={project}
                                urgency={urgency}
                                projectTasks={projectTasks}
                                expenses={expenses}
                                onUpdateProject={onUpdateProject}
                                onEditProject={() => onEditProject(project)}
                                onSaveAsTemplate={handleSaveAsTemplate}
                                isSavingTemplate={isSavingTemplate}
                            />
                        )}

                        {activeTab === 'PHASES' && (
                            <WorkspacePhasesTab
                                projectId={project.id}
                                phases={phases}
                                projectTasks={projectTasks}
                                isLoading={isLoadingDetails}
                                error={detailsError}
                                onRetry={onRetryDetails}
                                onAddPhase={onAddPhase}
                                onUpdatePhaseStatus={onUpdatePhaseStatus}
                                onDeletePhase={onDeletePhase}
                                onQuickCreateTaskInPhase={(phaseId) =>
                                    onQuickCreateTaskInPhase(project.id, phaseId)
                                }
                                onSelectTask={onSelectTask}
                                onToggleTaskDone={handleToggleTaskDone}
                                onShiftTaskAfterPredecessor={handleShiftTask}
                            />
                        )}

                        {activeTab === 'TEAM' && (
                            <WorkspaceTeamTab
                                project={project}
                                members={members}
                                users={users}
                                isLoading={isLoadingDetails}
                                onUpsertMember={onUpsertMember}
                                onRemoveMember={onRemoveMember}
                            />
                        )}

                        {activeTab === 'BUDGET' && (
                            <WorkspaceBudgetTab
                                project={project}
                                expenses={expenses}
                                isLoading={isLoadingDetails}
                                onAddExpense={onAddExpense}
                                onDeleteExpense={onDeleteExpense}
                            />
                        )}
                    </motion.div>
                </AnimatePresence>
            </div>
        </BaseModal>
    );
};

export default ProjectWorkspaceModal;
