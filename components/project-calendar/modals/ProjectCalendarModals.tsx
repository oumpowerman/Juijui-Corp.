import React from 'react';
import { Task, Channel, User, MasterOption } from '../../../types';
import {
    Project,
    ProjectCategoryOption,
    ProjectExpense,
    ProjectExpenseType,
    ProjectFormInput,
    ProjectMember,
    ProjectMemberRole,
    ProjectPhase,
    ProjectPhaseStatus,
    ProjectStatus,
    ProjectTemplate,
} from '../../../types/project';
import ProjectFormModal from './ProjectFormModal';
import ProjectDirectoryModal from './ProjectDirectoryModal';
import ProjectWorkspaceModal from './ProjectWorkspaceModal';
import QuickProjectTaskModal from './QuickProjectTaskModal';
import ProjectDayTasksModal from './ProjectDayTasksModal';
import DelayModal from '../../DelayModal';
import TeamTaskContextMenu, { TeamTaskContextMenuState } from '../../team/modals/TeamTaskContextMenu';
import TeamTaskDuplicateModal, { TeamTaskDuplicateRequest } from '../../team/modals/TeamTaskDuplicateModal';

export type UnifiedSaveTaskHandler = (
    task: Task & { _silentToast?: boolean }
) => Promise<boolean | void> | void;

export interface ProjectCalendarModalsProps {
    isDirectoryOpen: boolean;
    onCloseDirectory: () => void;
    projects: Project[];
    projectById: Map<string, Project>;
    sourceTasks: Task[];
    totalProjectsCount: number;
    hasMoreProjects: boolean;
    isLoadingProjects: boolean;
    isLoadingMoreProjects: boolean;
    projectsError: string | null;
    categories: ProjectCategoryOption[];
    users: User[];
    channels: Channel[];
    currentUser: User;
    masterOptions: MasterOption[];
    taskCountByProject: Map<string, number>;
    projectSearchQuery: string;
    projectCategoryFilter: string;
    projectStatusFilter: ProjectStatus | 'ALL';
    includeArchivedProjects: boolean;
    onProjectSearchChange: (q: string) => void;
    onProjectCategoryFilterChange: (cat: string) => void;
    onProjectStatusFilterChange: (st: ProjectStatus | 'ALL') => void;
    onIncludeArchivedProjectsChange: (val: boolean) => void;
    onLoadMoreProjects: () => void;
    onRefreshProjects: () => void;
    onOpenCreateProject: () => void;
    onOpenEditProject: (project: Project) => void;
    onOpenWorkspace: (project: Project) => void;
    onTogglePinProject: (project: Project) => void;
    onArchiveProject: (project: Project) => Promise<boolean>;
    onDeleteProject: (project: Project) => Promise<boolean>;
    onFilterSingleProject: (projectId: string) => void;
    workspaceProject: Project | null;
    workspaceProjectTasks: Task[];
    onCloseWorkspace: () => void;
    workspacePhases: ProjectPhase[];
    workspaceMembers: ProjectMember[];
    workspaceExpenses: ProjectExpense[];
    workspaceTemplates: ProjectTemplate[];
    isLoadingWorkspaceDetails: boolean;
    workspaceDetailsError: string | null;
    isMissingEnterpriseTables: boolean;
    onRetryWorkspaceDetails: () => void;
    onUpdateProjectFromWorkspace: (projectId: string, partial: Partial<ProjectFormInput>) => Promise<boolean>;
    onSaveProjectAsTemplate: (project: Project, phases: ProjectPhase[], tasks: Task[]) => Promise<void>;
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
    isProjectFormOpen: boolean;
    editingProject: Project | null;
    onCloseProjectForm: () => void;
    onSubmitProjectForm: (
        input: ProjectFormInput,
        existingId?: string,
        templateId?: string | null
    ) => Promise<Project | null>;
    onUploadProjectThumbnail: (file: File, projectId?: string) => Promise<string | null>;
    quickTaskModalState: {
        isOpen: boolean;
        initialDate: Date | null;
        editingTask: Task | null;
        defaultProjectId?: string | null;
        defaultPhaseId?: string | null;
    };
    fallbackQuickTaskProjectId: string | null;
    onCloseQuickTaskModal: () => void;
    onOpenQuickAdd: (date?: Date, projectIdOverride?: string | null, phaseIdOverride?: string | null) => void;
    onSelectTaskForQuickModal: (task: Task) => void;
    onQuickTaskProjectChange: (projectId: string) => void;
    onUnifiedSaveTask: UnifiedSaveTaskHandler;
    onQuickModalSaveTask?: UnifiedSaveTaskHandler;
    onUnifiedDeleteTask: (task: Task) => Promise<void>;
    onOpenFullTaskModal?: (task: Task) => void;
    dayModalState: { isOpen: boolean; date: Date | null; tasks: Task[] };
    onCloseDayModal: () => void;
    onTaskContextMenu: (e: React.MouseEvent, task: Task, date: Date) => void;
    pendingDelay: { task: Task; newStartDate: Date; newEndDate: Date } | null;
    onClosePendingDelay: () => void;
    onConfirmDelay: (reason: string) => void;
    contextMenu: TeamTaskContextMenuState | null;
    onCloseContextMenu: () => void;
    duplicateRequest: TeamTaskDuplicateRequest | null;
    onOpenDuplicateModal: (req: TeamTaskDuplicateRequest) => void;
    onCloseDuplicateModal: () => void;
}

export const ProjectCalendarModals: React.FC<ProjectCalendarModalsProps> = ({
    isDirectoryOpen,
    onCloseDirectory,
    projects,
    projectById,
    sourceTasks,
    totalProjectsCount,
    hasMoreProjects,
    isLoadingProjects,
    isLoadingMoreProjects,
    projectsError,
    categories,
    users,
    channels,
    currentUser,
    masterOptions,
    taskCountByProject,
    projectSearchQuery,
    projectCategoryFilter,
    projectStatusFilter,
    includeArchivedProjects,
    onProjectSearchChange,
    onProjectCategoryFilterChange,
    onProjectStatusFilterChange,
    onIncludeArchivedProjectsChange,
    onLoadMoreProjects,
    onRefreshProjects,
    onOpenCreateProject,
    onOpenEditProject,
    onOpenWorkspace,
    onTogglePinProject,
    onArchiveProject,
    onDeleteProject,
    onFilterSingleProject,
    workspaceProject,
    workspaceProjectTasks,
    onCloseWorkspace,
    workspacePhases,
    workspaceMembers,
    workspaceExpenses,
    workspaceTemplates,
    isLoadingWorkspaceDetails,
    workspaceDetailsError,
    isMissingEnterpriseTables,
    onRetryWorkspaceDetails,
    onUpdateProjectFromWorkspace,
    onSaveProjectAsTemplate,
    onAddPhase,
    onUpdatePhaseStatus,
    onDeletePhase,
    onUpsertMember,
    onRemoveMember,
    onAddExpense,
    onDeleteExpense,
    isProjectFormOpen,
    editingProject,
    onCloseProjectForm,
    onSubmitProjectForm,
    onUploadProjectThumbnail,
    quickTaskModalState,
    fallbackQuickTaskProjectId,
    onCloseQuickTaskModal,
    onOpenQuickAdd,
    onSelectTaskForQuickModal,
    onQuickTaskProjectChange,
    onUnifiedSaveTask,
    onQuickModalSaveTask,
    onUnifiedDeleteTask,
    onOpenFullTaskModal,
    dayModalState,
    onCloseDayModal,
    onTaskContextMenu,
    pendingDelay,
    onClosePendingDelay,
    onConfirmDelay,
    contextMenu,
    onCloseContextMenu,
    duplicateRequest,
    onOpenDuplicateModal,
    onCloseDuplicateModal,
}) => (
    <>
        <ProjectDirectoryModal
            isOpen={isDirectoryOpen}
            onClose={onCloseDirectory}
            projects={projects}
            allProjectTasks={sourceTasks}
            totalCount={totalProjectsCount}
            hasMore={hasMoreProjects}
            isLoading={isLoadingProjects}
            isLoadingMore={isLoadingMoreProjects}
            error={projectsError}
            categories={categories}
            users={users}
            taskCountByProject={taskCountByProject}
            searchQuery={projectSearchQuery}
            categoryFilter={projectCategoryFilter}
            statusFilter={projectStatusFilter}
            includeArchived={includeArchivedProjects}
            onSearchChange={onProjectSearchChange}
            onCategoryFilterChange={onProjectCategoryFilterChange}
            onStatusFilterChange={onProjectStatusFilterChange}
            onIncludeArchivedChange={onIncludeArchivedProjectsChange}
            onLoadMore={onLoadMoreProjects}
            onRetry={onRefreshProjects}
            onCreateProject={onOpenCreateProject}
            onEditProject={onOpenEditProject}
            onOpenProjectWorkspace={onOpenWorkspace}
            onTogglePin={onTogglePinProject}
            onArchiveProject={onArchiveProject}
            onFilterSingleProject={onFilterSingleProject}
        />

        <ProjectWorkspaceModal
            isOpen={Boolean(workspaceProject)}
            onClose={onCloseWorkspace}
            project={workspaceProject}
            projectTasks={workspaceProjectTasks}
            users={users}
            phases={workspacePhases}
            members={workspaceMembers}
            expenses={workspaceExpenses}
            isLoadingDetails={isLoadingWorkspaceDetails}
            detailsError={workspaceDetailsError}
            isMissingEnterpriseTables={isMissingEnterpriseTables}
            onRetryDetails={onRetryWorkspaceDetails}
            onUpdateProject={onUpdateProjectFromWorkspace}
            onEditProject={onOpenEditProject}
            onSaveAsTemplate={onSaveProjectAsTemplate}
            onAddPhase={onAddPhase}
            onUpdatePhaseStatus={onUpdatePhaseStatus}
            onDeletePhase={onDeletePhase}
            onUpsertMember={onUpsertMember}
            onRemoveMember={onRemoveMember}
            onAddExpense={onAddExpense}
            onDeleteExpense={onDeleteExpense}
            onQuickCreateTaskInPhase={(projId, pId) => onOpenQuickAdd(new Date(), projId, pId)}
            onSelectTask={onSelectTaskForQuickModal}
            onSaveTask={onUnifiedSaveTask}
        />

        <ProjectFormModal
            isOpen={isProjectFormOpen}
            onClose={onCloseProjectForm}
            project={editingProject}
            categories={categories}
            templates={workspaceTemplates}
            users={users}
            currentUser={currentUser}
            onSubmit={onSubmitProjectForm}
            onUploadThumbnail={onUploadProjectThumbnail}
            onArchive={onArchiveProject}
            onDelete={onDeleteProject}
            zIndexClass="z-[60]"
        />

        <QuickProjectTaskModal
            isOpen={quickTaskModalState.isOpen}
            onClose={onCloseQuickTaskModal}
            initialDate={quickTaskModalState.initialDate}
            defaultProjectId={quickTaskModalState.defaultProjectId ?? fallbackQuickTaskProjectId}
            defaultPhaseId={quickTaskModalState.defaultPhaseId}
            editingTask={quickTaskModalState.editingTask}
            projects={projects}
            projectById={projectById}
            phases={workspacePhases}
            allProjectTasks={sourceTasks}
            users={users}
            currentUser={currentUser}
            masterOptions={masterOptions}
            onSave={onQuickModalSaveTask ?? onUnifiedSaveTask}
            onOpenFullTaskModal={onOpenFullTaskModal}
            onRequestCreateProject={onOpenCreateProject}
            onSelectedProjectChange={onQuickTaskProjectChange}
        />

        <ProjectDayTasksModal
            isOpen={dayModalState.isOpen}
            date={dayModalState.date}
            tasks={dayModalState.tasks}
            projectById={projectById}
            users={users}
            masterOptions={masterOptions}
            onClose={onCloseDayModal}
            onSelectTask={onSelectTaskForQuickModal}
            onAddTaskOnDate={(date) => onOpenQuickAdd(date)}
            onTaskContextMenu={onTaskContextMenu}
        />

        {pendingDelay && (
            <DelayModal
                isOpen={Boolean(pendingDelay)}
                onClose={onClosePendingDelay}
                onConfirm={onConfirmDelay}
                taskTitle={pendingDelay.task.title}
                oldDate={new Date(pendingDelay.task.endDate || pendingDelay.task.startDate)}
                newDate={pendingDelay.newEndDate}
            />
        )}

        <TeamTaskContextMenu
            menuState={contextMenu}
            onClose={onCloseContextMenu}
            onEdit={onSelectTaskForQuickModal}
            onDuplicate={(task, userId, date) => {
                const startDate = task.startDate ? new Date(task.startDate) : date;
                const endDate = task.endDate ? new Date(task.endDate) : startDate;
                const targetUser = users.find((u) => u.id === userId);
                onOpenDuplicateModal({
                    sourceTask: task,
                    targetUserId: userId,
                    targetUser,
                    startDate,
                    endDate,
                });
            }}
            onDelete={onUnifiedDeleteTask}
        />

        <TeamTaskDuplicateModal
            isOpen={Boolean(duplicateRequest)}
            request={duplicateRequest}
            users={users}
            channels={channels}
            masterOptions={masterOptions}
            onClose={onCloseDuplicateModal}
            onConfirm={async (duplicatedTask) => {
                await onUnifiedSaveTask(duplicatedTask);
            }}
        />
    </>
);

export default ProjectCalendarModals;
