import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { startOfDay, endOfDay } from 'date-fns';
import { Task, Channel, User, MasterOption, TaskType } from '../../types';
import { Project, ProjectCategoryOption, ProjectFormInput, ProjectStatus } from '../../types/project';
import { DEFAULT_PROJECT_CATEGORIES } from '../../constants/projectConstants';
import { isTaskCompleted } from '../../constants';
import { createDemoProjectTasks } from '../../mocks/demoProjects';
import { useProjects } from '../../hooks/useProjects';
import { useProjectWorkspace } from '../../hooks/useProjectWorkspace';
import { useCalendarHighlights } from '../../hooks/useCalendarHightlights';
import { useTaskContext } from '../../context/TaskContext';
import { useDemoSandbox } from '../../context/DemoSandboxContext';
import { useToast } from '../../context/ToastContext';
import { useProjectCalendar } from './hooks/useProjectCalendar';
import { viewModeVariants } from './motion/projectCalendarMotion';
import ProjectCalendarHeader from './ProjectCalendarHeader';
import ProjectSecondaryHeader from './ProjectSecondaryHeader';
import ProjectCalendarGrid from './ProjectCalendarGrid';
import ProjectLanesView from './ProjectLanesView';
import ProjectCalendarModals, { type UnifiedSaveTaskHandler } from './modals/ProjectCalendarModals';
import { TeamTaskContextMenuState } from '../team/modals/TeamTaskContextMenu';
import { TeamTaskDuplicateRequest } from '../team/modals/TeamTaskDuplicateModal';

export interface ProjectCalendarViewProps {
    tasks: Task[];
    channels: Channel[];
    users: User[];
    currentUser: User;
    masterOptions: MasterOption[];
    onSelectTask: (task: Task) => void;
    onSaveTask: (task: Task) => Promise<boolean | void> | boolean | void;
    onDeleteTask: (taskId: string, taskType?: TaskType) => Promise<boolean | void> | boolean | void;
    onDelayTask: (taskId: string, targetDate: Date, reason: string) => void;
    onRangeChange?: (date: Date) => void;
    isFetching?: boolean;
}

interface PendingDelayState {
    task: Task;
    newStartDate: Date;
    newEndDate: Date;
}

export const ProjectCalendarView: React.FC<ProjectCalendarViewProps> = ({
    tasks,
    channels,
    users,
    currentUser,
    masterOptions,
    onSelectTask,
    onSaveTask,
    onDeleteTask,
    onDelayTask,
    onRangeChange,
    isFetching = false,
}) => {
    const { fetchCompletedTasks } = useTaskContext();
    const { isDemoMode } = useDemoSandbox();
    const { showToast } = useToast();

    // Demo Sandbox local tasks (zero DB writes in demo mode)
    const [demoTasks, setDemoTasks] = useState<Task[]>(() => createDemoProjectTasks(currentUser?.id));

    useEffect(() => {
        if (isDemoMode) {
            setDemoTasks(createDemoProjectTasks(currentUser?.id));
        }
    }, [currentUser?.id, isDemoMode]);

    // Server-side project query state (shared by Directory Modal & Project list)
    const [projectSearchQuery, setProjectSearchQuery] = useState<string>('');
    const [projectCategoryFilter, setProjectCategoryFilter] = useState<string>('ALL');
    const [projectStatusFilter, setProjectStatusFilter] = useState<ProjectStatus | 'ALL'>('ALL');
    const [includeArchivedProjects, setIncludeArchivedProjects] = useState<boolean>(false);

    const {
        projects,
        pinnedProjects,
        projectById,
        totalCount: totalProjectsCount,
        hasMore: hasMoreProjects,
        isLoading: isLoadingProjects,
        isLoadingMore: isLoadingMoreProjects,
        error: projectsError,
        isMissingTable,
        loadMore: loadMoreProjects,
        refresh: refreshProjects,
        ensureProjectsLoaded,
        createProject,
        updateProject,
        uploadProjectThumbnail,
        updateProjectThumbnail,
        togglePinProject,
        archiveProject,
        softDeleteProject,
    } = useProjects({
        currentUserId: currentUser?.id,
        searchQuery: projectSearchQuery,
        categoryFilter: projectCategoryFilter,
        statusFilter: projectStatusFilter,
        includeArchived: includeArchivedProjects,
    });

    // Merge default project categories with org custom PROJECT_CATEGORY master options
    const categories = useMemo<ProjectCategoryOption[]>(() => {
        const map = new Map<string, ProjectCategoryOption>();
        DEFAULT_PROJECT_CATEGORIES.forEach((c) => map.set(c.key, c));
        (masterOptions || [])
            .filter((opt) => opt.type === 'PROJECT_CATEGORY' && opt.isActive)
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .forEach((opt) => {
                map.set(opt.key, { key: opt.key, label: opt.label });
            });
        return Array.from(map.values());
    }, [masterOptions]);

    // Modal & overlay state
    const [isDirectoryOpen, setIsDirectoryOpen] = useState(false);
    const [isProjectFormOpen, setIsProjectFormOpen] = useState(false);
    const [editingProject, setEditingProject] = useState<Project | null>(null);
    const [workspaceProjectId, setWorkspaceProjectId] = useState<string | null>(null);
    const [quickTaskProjectId, setQuickTaskProjectId] = useState<string | null>(null);

    const [quickTaskModalState, setQuickTaskModalState] = useState<{
        isOpen: boolean;
        initialDate: Date | null;
        editingTask: Task | null;
        defaultProjectId?: string | null;
        defaultPhaseId?: string | null;
    }>({
        isOpen: false,
        initialDate: null,
        editingTask: null,
        defaultProjectId: null,
        defaultPhaseId: null,
    });

    const activeWorkspaceQueryProjectId =
        workspaceProjectId || (quickTaskModalState.isOpen ? quickTaskProjectId : null);

    const workspace = useProjectWorkspace({
        activeProjectId: activeWorkspaceQueryProjectId,
        currentUserId: currentUser?.id,
    });

    const [dayModalDate, setDayModalDate] = useState<Date | null>(null);

    const [pendingDelay, setPendingDelay] = useState<PendingDelayState | null>(null);
    const [contextMenu, setContextMenu] = useState<TeamTaskContextMenuState | null>(null);
    const [duplicateRequest, setDuplicateRequest] = useState<TeamTaskDuplicateRequest | null>(null);

    // Unified task source (Demo in-memory vs Real Supabase TaskContext — includes linked CONTENT items)
    const sourceTasks = useMemo<Task[]>(() => {
        const list = isDemoMode ? demoTasks : tasks;
        return list.filter((t) => Boolean(t.projectId));
    }, [demoTasks, isDemoMode, tasks]);

    const handleUnifiedSaveTask = useCallback(
        async (taskPayload: Parameters<UnifiedSaveTaskHandler>[0]): Promise<boolean> => {
            if (isDemoMode) {
                const silent = Boolean(taskPayload._silentToast);
                const cleanPayload: Task = { ...taskPayload };
                delete (cleanPayload as Task & { _silentToast?: boolean; _isNewImport?: boolean })._silentToast;
                delete (cleanPayload as Task & { _silentToast?: boolean; _isNewImport?: boolean })._isNewImport;
                setDemoTasks((prev) => {
                    if (!cleanPayload.id) {
                        const created: Task = {
                            ...cleanPayload,
                            id: `demo-ptask-${Date.now()}`,
                            createdAt: new Date(),
                            updatedAt: new Date(),
                        };
                        return [created, ...prev];
                    }
                    const exists = prev.some((t) => t.id === cleanPayload.id);
                    if (!exists) {
                        return [cleanPayload, ...prev];
                    }
                    return prev.map((t) => (t.id === cleanPayload.id ? { ...t, ...cleanPayload } : t));
                });
                if (!silent) {
                    showToast('บันทึกขั้นตอนงานแล้ว (โหมดทดลอง)', 'success');
                }
                return true;
            }
            const res = await onSaveTask(taskPayload);
            return res !== false;
        },
        [isDemoMode, onSaveTask, showToast]
    );

    const handleUnifiedDeleteTask = useCallback(
        async (task: Task) => {
            if (isDemoMode) {
                setDemoTasks((prev) => prev.filter((t) => t.id !== task.id));
                showToast('ลบขั้นตอนงานแล้ว (โหมดทดลอง)', 'info');
                return;
            }
            await onDeleteTask(task.id, task.type === 'CONTENT' ? 'CONTENT' : 'TASK');
        },
        [isDemoMode, onDeleteTask, showToast]
    );

    const calendar = useProjectCalendar({
        currentUserId: currentUser?.id,
        tasks: sourceTasks,
        onMoveTask: handleUnifiedSaveTask,
        onRequestDelay: isDemoMode
            ? undefined
            : (task, newStartDate, newEndDate) => {
                  setPendingDelay({ task, newStartDate, newEndDate });
              },
        onRangeChange: isDemoMode ? undefined : onRangeChange,
    });

    const handleQuickModalSaveTask = useCallback(
        async (taskPayload: Task): Promise<boolean> => {
            const saved = await handleUnifiedSaveTask(taskPayload);
            if (!saved) return false;

            if (taskPayload.projectId) {
                if (
                    calendar.selectedProjectIds.length > 0 &&
                    !calendar.selectedProjectIds.includes(taskPayload.projectId)
                ) {
                    calendar.setSelectedProjectIds((prev) =>
                        prev.includes(taskPayload.projectId as string)
                            ? prev
                            : [...prev, taskPayload.projectId as string]
                    );
                }

                if (calendar.selectedWorkstreams.length > 0) {
                    const ws =
                        taskPayload.workstream ||
                        (taskPayload.type === 'CONTENT' ? 'CONTENT_ADS' : 'GENERAL');
                    if (!calendar.selectedWorkstreams.includes(ws)) {
                        calendar.setSelectedWorkstreams((prev) =>
                            prev.includes(ws) ? prev : [...prev, ws]
                        );
                    }
                }

                if (
                    calendar.selectedTaskStatuses.length > 0 &&
                    !calendar.selectedTaskStatuses.includes(String(taskPayload.status))
                ) {
                    calendar.setSelectedTaskStatuses((prev) =>
                        prev.includes(String(taskPayload.status))
                            ? prev
                            : [...prev, String(taskPayload.status)]
                    );
                } else if (isTaskCompleted(String(taskPayload.status)) && !calendar.showCompleted) {
                    calendar.setShowCompleted(true);
                }

                if (calendar.urgentOnly && taskPayload.priority !== 'URGENT') {
                    calendar.setUrgentOnly(false);
                }

                if (!taskPayload.isUnscheduled) {
                    const tStart = startOfDay(new Date(taskPayload.startDate || taskPayload.endDate));
                    const tEnd = endOfDay(new Date(taskPayload.endDate || taskPayload.startDate));
                    const rStart = startOfDay(calendar.rangeStart);
                    const rEnd = endOfDay(calendar.rangeEnd);
                    if (tEnd < rStart || tStart > rEnd) {
                        calendar.jumpToDate(tStart);
                    }
                }
            }

            return true;
        },
        [calendar, handleUnifiedSaveTask]
    );

    const { highlights } = useCalendarHighlights(calendar.currentDate);

    // Sync Expand toggle with global calendar-focus-mode (hides Sidebar & Mobile Dock for true full-screen)
    useEffect(() => {
        if (calendar.isExpanded) {
            document.body.classList.add('calendar-focus-mode');
        } else {
            document.body.classList.remove('calendar-focus-mode');
        }
        return () => {
            document.body.classList.remove('calendar-focus-mode');
        };
    }, [calendar.isExpanded]);

    // Lazy-load completed tasks when showCompleted or a completed status filter is active
    const needsCompletedFetch =
        calendar.showCompleted ||
        calendar.selectedTaskStatuses.some((st) => isTaskCompleted(st));

    useEffect(() => {
        if (!needsCompletedFetch || isDemoMode) return;
        fetchCompletedTasks({
            startDate: calendar.rangeStart,
            endDate: calendar.rangeEnd,
        });
    }, [
        calendar.rangeEnd,
        calendar.rangeStart,
        fetchCompletedTasks,
        isDemoMode,
        needsCompletedFetch,
    ]);

    // Ensure Workspace KPIs, Phases & Pipeline always include completed tasks across the project
    useEffect(() => {
        if (!workspaceProjectId || isDemoMode) return;
        fetchCompletedTasks({ limit: 200 });
    }, [fetchCompletedTasks, isDemoMode, workspaceProjectId]);

    // Ensure every project referenced by visible tasks or active selection is hydrated in projectById
    useEffect(() => {
        const neededIds = new Set<string>(calendar.selectedProjectIds);
        sourceTasks.forEach((t) => {
            if (t.projectId) neededIds.add(t.projectId);
        });
        if (neededIds.size > 0) {
            ensureProjectsLoaded(Array.from(neededIds));
        }
    }, [calendar.selectedProjectIds, ensureProjectsLoaded, sourceTasks]);

    // Filtered tasks for Month / Week / Project Lanes views
    const filteredTasks = useMemo(() => {
        const selectedProjSet = new Set(calendar.selectedProjectIds);
        const selectedWorkstreamSet = new Set(calendar.selectedWorkstreams);
        const selectedAssigneeSet = new Set(calendar.selectedAssigneeIds);
        const selectedStatusSet = new Set(calendar.selectedTaskStatuses);

        return sourceTasks.filter((task) => {
            if (task.isUnscheduled) return false;
            if (!calendar.includeContentTasks && task.type === 'CONTENT') return false;

            if (selectedStatusSet.size > 0) {
                if (!selectedStatusSet.has(String(task.status))) return false;
            } else if (!calendar.showCompleted && isTaskCompleted(task.status as string)) {
                return false;
            }

            if (selectedWorkstreamSet.size > 0) {
                const ws = task.workstream || (task.type === 'CONTENT' ? 'CONTENT_ADS' : 'GENERAL');
                if (!selectedWorkstreamSet.has(ws)) return false;
            }

            const pid = task.projectId || '';
            if (selectedProjSet.size > 0 && !selectedProjSet.has(pid)) {
                return false;
            }

            if (selectedProjSet.size === 0 && !includeArchivedProjects) {
                const proj = projectById.get(pid);
                if (proj && proj.status === 'ARCHIVED') return false;
            }

            if (selectedAssigneeSet.size > 0) {
                const hasMatch = (task.assigneeIds || []).some((uid) =>
                    selectedAssigneeSet.has(uid)
                );
                if (!hasMatch) return false;
            }

            if (calendar.urgentOnly && task.priority !== 'URGENT') {
                return false;
            }

            return true;
        });
    }, [
        calendar.includeContentTasks,
        calendar.selectedAssigneeIds,
        calendar.selectedProjectIds,
        calendar.selectedTaskStatuses,
        calendar.selectedWorkstreams,
        calendar.showCompleted,
        calendar.urgentOnly,
        includeArchivedProjects,
        projectById,
        sourceTasks,
    ]);

    // Count milestones per project within the active calendar period
    const taskCountByProject = useMemo(() => {
        const map = new Map<string, number>();
        const rStart = startOfDay(calendar.rangeStart);
        const rEnd = endOfDay(calendar.rangeEnd);

        sourceTasks.forEach((task) => {
            if (!task.projectId || task.isUnscheduled) return;
            if (!needsCompletedFetch && isTaskCompleted(task.status as string)) return;
            const tStart = startOfDay(new Date(task.startDate || task.endDate));
            const tEnd = endOfDay(new Date(task.endDate || task.startDate));
            if (tStart <= rEnd && tEnd >= rStart) {
                map.set(task.projectId, (map.get(task.projectId) || 0) + 1);
            }
        });
        return map;
    }, [calendar.rangeEnd, calendar.rangeStart, needsCompletedFetch, sourceTasks]);

    // Count visible tasks in the current range for header summary
    const visiblePeriodTaskCount = useMemo(() => {
        const rStart = startOfDay(calendar.rangeStart);
        const rEnd = endOfDay(calendar.rangeEnd);
        return filteredTasks.filter((t) => {
            const tStart = startOfDay(new Date(t.startDate || t.endDate));
            const tEnd = endOfDay(new Date(t.endDate || t.startDate));
            return tStart <= rEnd && tEnd >= rStart;
        }).length;
    }, [calendar.rangeEnd, calendar.rangeStart, filteredTasks]);

    const getTasksForDay = useCallback(
        (day: Date): Task[] => {
            const dStart = startOfDay(day);
            const dEnd = endOfDay(day);
            return filteredTasks.filter((t) => {
                const tStart = startOfDay(new Date(t.startDate || t.endDate));
                const tEnd = endOfDay(new Date(t.endDate || t.startDate));
                return tStart <= dEnd && tEnd >= dStart;
            });
        },
        [filteredTasks]
    );

    // Handlers
    const fallbackQuickTaskProjectId =
        calendar.selectedProjectIds.length === 1 ? calendar.selectedProjectIds[0] : null;

    const handleOpenQuickAdd = useCallback(
        (date?: Date, projectIdOverride?: string | null, phaseIdOverride?: string | null) => {
            const targetProjectId =
                projectIdOverride !== undefined
                    ? projectIdOverride
                    : fallbackQuickTaskProjectId;
            setQuickTaskProjectId(targetProjectId || null);
            setQuickTaskModalState({
                isOpen: true,
                initialDate: date || new Date(),
                editingTask: null,
                defaultProjectId: targetProjectId,
                defaultPhaseId: phaseIdOverride ?? null,
            });
        },
        [fallbackQuickTaskProjectId]
    );

    const handleDayClick = useCallback(
        (day: Date, dayTasks: Task[]) => {
            if (dayTasks.length === 0) {
                handleOpenQuickAdd(day);
                return;
            }
            setDayModalDate(day);
        },
        [handleOpenQuickAdd]
    );

    const dayModalState = useMemo(
        () => ({
            isOpen: Boolean(dayModalDate),
            date: dayModalDate,
            tasks: dayModalDate ? getTasksForDay(dayModalDate) : [],
        }),
        [dayModalDate, getTasksForDay]
    );

    const handleTaskClick = useCallback(
        (task: Task) => {
            if (task.type === 'CONTENT' && !isDemoMode) {
                onSelectTask(task);
                return;
            }
            setQuickTaskProjectId(task.projectId || null);
            setQuickTaskModalState({
                isOpen: true,
                initialDate: task.startDate ? new Date(task.startDate) : new Date(),
                editingTask: task,
                defaultProjectId: task.projectId || null,
                defaultPhaseId: task.phaseId || null,
            });
        },
        [isDemoMode, onSelectTask]
    );

    const handleTaskContextMenu = useCallback((e: React.MouseEvent, task: Task, date: Date) => {
        setContextMenu({
            x: e.clientX,
            y: e.clientY,
            task,
            userId: task.assigneeIds?.[0] || '',
            date,
        });
    }, []);

    const handleSubmitProjectForm = useCallback(
        async (
            input: ProjectFormInput,
            existingId?: string,
            templateId?: string | null
        ): Promise<Project | null> => {
            if (existingId) {
                return updateProject(existingId, input);
            }
            const created = await createProject(input);
            if (created) {
                if (
                    calendar.selectedProjectIds.length > 0 &&
                    !calendar.selectedProjectIds.includes(created.id)
                ) {
                    calendar.setSelectedProjectIds((prev) =>
                        prev.includes(created.id) ? prev : [...prev, created.id]
                    );
                }
                if (templateId) {
                    const tpl = workspace.templates.find((t) => t.id === templateId);
                    if (tpl) {
                        await workspace.applyTemplateToProject(
                            created,
                            tpl,
                            input.startDate || new Date(),
                            handleUnifiedSaveTask
                        );
                    }
                }
            }
            return created;
        },
        [calendar, createProject, handleUnifiedSaveTask, updateProject, workspace]
    );

    const handleConfirmDelay = useCallback(
        async (reason: string) => {
            if (!pendingDelay) return;
            const { task, newStartDate, newEndDate } = pendingDelay;
            setPendingDelay(null);
            if (!isDemoMode) {
                await Promise.resolve(onDelayTask(task.id, newEndDate, reason));
            }
            const spanPayload: Task & { _silentToast?: boolean } = {
                ...task,
                startDate: newStartDate,
                endDate: newEndDate,
                isUnscheduled: false,
                _patchFields: ['startDate', 'endDate', 'isUnscheduled'],
                _silentToast: !isDemoMode,
            };
            await handleUnifiedSaveTask(spanPayload);
        },
        [handleUnifiedSaveTask, isDemoMode, onDelayTask, pendingDelay]
    );

    const hasActiveFilters =
        calendar.selectedProjectIds.length > 0 ||
        calendar.selectedWorkstreams.length > 0 ||
        calendar.selectedAssigneeIds.length > 0 ||
        calendar.selectedTaskStatuses.length > 0 ||
        !calendar.includeContentTasks ||
        calendar.urgentOnly ||
        calendar.showCompleted ||
        calendar.hideEmptyProjects;

    const workspaceProject = useMemo(
        () => (workspaceProjectId ? projectById.get(workspaceProjectId) || null : null),
        [projectById, workspaceProjectId]
    );

    const workspaceProjectTasks = useMemo(
        () =>
            workspaceProjectId
                ? sourceTasks.filter((t) => t.projectId === workspaceProjectId)
                : [],
        [sourceTasks, workspaceProjectId]
    );

    return (
        <MotionConfig reducedMotion="user">
            <div className="flex flex-col h-full w-full min-w-0 overflow-hidden bg-white">
                {/* Minimal Enterprise Header + Unified Filter & Overflow Menu */}
                <ProjectCalendarHeader
                    currentDate={calendar.currentDate}
                    navDirection={calendar.navDirection}
                    calendarViewType={calendar.calendarViewType}
                isExpanded={calendar.isExpanded}
                isSecondaryBarOpen={calendar.isSecondaryBarOpen}
                visibleTaskCount={visiblePeriodTaskCount}
                users={users}
                currentUser={currentUser}
                masterOptions={masterOptions}
                projects={projects}
                pinnedProjects={pinnedProjects}
                projectById={projectById}
                hasMoreProjects={hasMoreProjects}
                isLoadingMoreProjects={isLoadingMoreProjects}
                selectedProjectIds={calendar.selectedProjectIds}
                selectedWorkstreams={calendar.selectedWorkstreams}
                selectedAssigneeIds={calendar.selectedAssigneeIds}
                selectedTaskStatuses={calendar.selectedTaskStatuses}
                includeContentTasks={calendar.includeContentTasks}
                urgentOnly={calendar.urgentOnly}
                showCompleted={calendar.showCompleted}
                hideEmptyProjects={calendar.hideEmptyProjects}
                taskCountByProject={taskCountByProject}
                onPrevPeriod={calendar.prevPeriod}
                onNextPeriod={calendar.nextPeriod}
                onGoToToday={calendar.goToToday}
                onJumpToDate={calendar.jumpToDate}
                onChangeViewType={calendar.setCalendarViewType}
                onToggleExpanded={() => calendar.setIsExpanded((prev) => !prev)}
                onToggleSecondaryBar={() => calendar.setIsSecondaryBarOpen((prev) => !prev)}
                onSelectProjects={calendar.setSelectedProjectIds}
                onSelectedWorkstreamsChange={calendar.setSelectedWorkstreams}
                onSelectedAssigneeIdsChange={calendar.setSelectedAssigneeIds}
                onSelectedTaskStatusesChange={calendar.setSelectedTaskStatuses}
                onToggleIncludeContentTasks={() =>
                    calendar.setIncludeContentTasks(!calendar.includeContentTasks)
                }
                onToggleUrgentOnly={() => calendar.setUrgentOnly(!calendar.urgentOnly)}
                onToggleShowCompleted={() => calendar.setShowCompleted(!calendar.showCompleted)}
                onToggleHideEmptyProjects={() =>
                    calendar.setHideEmptyProjects(!calendar.hideEmptyProjects)
                }
                onTogglePinProject={togglePinProject}
                onLoadMoreProjects={loadMoreProjects}
                onResetAllFilters={calendar.resetFilters}
                onOpenDirectory={() => setIsDirectoryOpen(true)}
                onOpenCreateProject={() => {
                    setEditingProject(null);
                    setIsProjectFormOpen(true);
                }}
                onOpenCreateTask={() => handleOpenQuickAdd(new Date())}
            />

            {/* Collapsible Pinned Project Chips & Quick Filter Strip */}
            <ProjectSecondaryHeader
                show={calendar.isSecondaryBarOpen}
                pinnedProjects={pinnedProjects}
                selectedProjectIds={calendar.selectedProjectIds}
                taskCountByProject={taskCountByProject}
                urgentOnly={calendar.urgentOnly}
                showCompleted={calendar.showCompleted}
                hasActiveFilters={hasActiveFilters}
                onToggleProject={calendar.toggleProjectSelection}
                onClearProjectSelection={() => calendar.setSelectedProjectIds([])}
                onTogglePinProject={togglePinProject}
                onOpenDirectory={() => setIsDirectoryOpen(true)}
                onToggleUrgentOnly={() => calendar.setUrgentOnly(!calendar.urgentOnly)}
                onToggleShowCompleted={() => calendar.setShowCompleted(!calendar.showCompleted)}
                onResetAllFilters={calendar.resetFilters}
            />

            {/* Main Viewport: Smooth View Mode Switching (MONTH <-> WEEK <-> LANES) */}
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
                <AnimatePresence mode="wait" initial={false}>
                    {calendar.calendarViewType === 'LANES' ? (
                        <motion.div
                            key="view-LANES"
                            variants={viewModeVariants}
                            initial="initial"
                            animate="animate"
                            exit="exit"
                            className="flex-1 min-h-0 flex flex-col overflow-hidden"
                        >
                            <ProjectLanesView
                                days={calendar.monthDays}
                                navDirection={calendar.navDirection}
                                periodKey={calendar.periodKey}
                                currentDate={calendar.currentDate}
                                tasks={filteredTasks}
                                allProjectTasks={sourceTasks}
                                projects={projects}
                                pinnedProjects={pinnedProjects}
                                projectById={projectById}
                                selectedProjectIds={calendar.selectedProjectIds}
                                includeArchivedProjects={includeArchivedProjects}
                                hideEmptyProjects={calendar.hideEmptyProjects}
                                portfolioSort={calendar.portfolioSort}
                                users={users}
                                masterOptions={masterOptions}
                                highlights={highlights}
                                isExpanded={calendar.isExpanded}
                                isLoading={isLoadingProjects || isFetching}
                                projectsTotalCount={totalProjectsCount}
                                hasActiveFilters={hasActiveFilters}
                                error={projectsError}
                                isMissingTable={isMissingTable}
                                dragOverDate={calendar.dragOverDate}
                                onQuickAddInProject={(projectId, day) =>
                                    handleOpenQuickAdd(day, projectId)
                                }
                                onDragOver={calendar.handleDragOver}
                                onDragLeave={calendar.handleDragLeave}
                                onDrop={calendar.handleDrop}
                                onTaskDragStart={calendar.handleTaskDragStart}
                                onTaskClick={handleTaskClick}
                                onTaskContextMenu={handleTaskContextMenu}
                                onTogglePinProject={togglePinProject}
                                onUploadProjectThumbnail={updateProjectThumbnail}
                                onToggleHideEmptyProjects={() =>
                                    calendar.setHideEmptyProjects(!calendar.hideEmptyProjects)
                                }
                                onPortfolioSortChange={calendar.setPortfolioSort}
                                onOpenProjectWorkspace={(proj) => setWorkspaceProjectId(proj.id)}
                                onRetry={refreshProjects}
                                onResetFilters={calendar.resetFilters}
                                onCreateProject={() => {
                                    setEditingProject(null);
                                    setIsProjectFormOpen(true);
                                }}
                            />
                        </motion.div>
                    ) : (
                        <motion.div
                            key={`view-${calendar.calendarViewType}`}
                            variants={viewModeVariants}
                            initial="initial"
                            animate="animate"
                            exit="exit"
                            className="flex-1 min-h-0 flex flex-col overflow-hidden"
                        >
                            <ProjectCalendarGrid
                                calendarViewType={calendar.calendarViewType}
                                navDirection={calendar.navDirection}
                                periodKey={calendar.periodKey}
                                weeks={calendar.weeks}
                                currentDate={calendar.currentDate}
                                tasks={filteredTasks}
                                projectById={projectById}
                                users={users}
                                masterOptions={masterOptions}
                                highlights={highlights}
                                isExpanded={calendar.isExpanded}
                                isLoading={isLoadingProjects || isFetching}
                                projectsTotalCount={totalProjectsCount}
                                hasActiveFilters={hasActiveFilters}
                                isSecondaryBarOpen={calendar.isSecondaryBarOpen}
                                error={projectsError}
                                isMissingTable={isMissingTable}
                                dragOverDate={calendar.dragOverDate}
                                getTasksForDay={getTasksForDay}
                                onDayClick={handleDayClick}
                                onQuickAddOnDay={(day) => handleOpenQuickAdd(day)}
                                onDragOver={calendar.handleDragOver}
                                onDragLeave={calendar.handleDragLeave}
                                onDrop={calendar.handleDrop}
                                onTaskDragStart={calendar.handleTaskDragStart}
                                onTaskClick={handleTaskClick}
                                onTaskContextMenu={handleTaskContextMenu}
                                onRetry={refreshProjects}
                                onResetFilters={calendar.resetFilters}
                                onCreateProject={() => {
                                    setEditingProject(null);
                                    setIsProjectFormOpen(true);
                                }}
                            />
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            <ProjectCalendarModals
                isDirectoryOpen={isDirectoryOpen}
                onCloseDirectory={() => setIsDirectoryOpen(false)}
                projects={projects}
                projectById={projectById}
                sourceTasks={sourceTasks}
                totalProjectsCount={totalProjectsCount}
                hasMoreProjects={hasMoreProjects}
                isLoadingProjects={isLoadingProjects}
                isLoadingMoreProjects={isLoadingMoreProjects}
                projectsError={projectsError}
                categories={categories}
                users={users}
                channels={channels}
                currentUser={currentUser}
                masterOptions={masterOptions}
                taskCountByProject={taskCountByProject}
                projectSearchQuery={projectSearchQuery}
                projectCategoryFilter={projectCategoryFilter}
                projectStatusFilter={projectStatusFilter}
                includeArchivedProjects={includeArchivedProjects}
                onProjectSearchChange={setProjectSearchQuery}
                onProjectCategoryFilterChange={setProjectCategoryFilter}
                onProjectStatusFilterChange={setProjectStatusFilter}
                onIncludeArchivedProjectsChange={setIncludeArchivedProjects}
                onLoadMoreProjects={loadMoreProjects}
                onRefreshProjects={refreshProjects}
                onOpenCreateProject={() => {
                    setEditingProject(null);
                    setIsProjectFormOpen(true);
                }}
                onOpenEditProject={(proj) => {
                    setEditingProject(proj);
                    setIsProjectFormOpen(true);
                }}
                onOpenWorkspace={(proj) => setWorkspaceProjectId(proj.id)}
                onTogglePinProject={togglePinProject}
                onArchiveProject={archiveProject}
                onDeleteProject={softDeleteProject}
                onFilterSingleProject={(projectId) => calendar.setSelectedProjectIds([projectId])}
                workspaceProject={workspaceProject}
                workspaceProjectTasks={workspaceProjectTasks}
                onCloseWorkspace={() => setWorkspaceProjectId(null)}
                workspacePhases={workspace.phases}
                workspaceMembers={workspace.members}
                workspaceExpenses={workspace.expenses}
                workspaceTemplates={workspace.templates}
                isLoadingWorkspaceDetails={workspace.isLoadingDetails}
                workspaceDetailsError={workspace.detailsError}
                isMissingEnterpriseTables={workspace.isMissingEnterpriseTables}
                onRetryWorkspaceDetails={workspace.refreshDetails}
                onUpdateProjectFromWorkspace={async (projId, partial) => {
                    const updated = await updateProject(projId, partial);
                    return Boolean(updated);
                }}
                onSaveProjectAsTemplate={async (proj, phs, pTasks) => {
                    await workspace.saveProjectAsTemplate(proj, phs, pTasks);
                }}
                onAddPhase={workspace.addPhase}
                onUpdatePhaseStatus={workspace.updatePhaseStatus}
                onDeletePhase={workspace.deletePhase}
                onUpsertMember={workspace.upsertMember}
                onRemoveMember={workspace.removeMember}
                onAddExpense={workspace.addExpense}
                onDeleteExpense={workspace.deleteExpense}
                isProjectFormOpen={isProjectFormOpen}
                editingProject={editingProject}
                onCloseProjectForm={() => {
                    setIsProjectFormOpen(false);
                    setEditingProject(null);
                }}
                onSubmitProjectForm={handleSubmitProjectForm}
                onUploadProjectThumbnail={uploadProjectThumbnail}
                quickTaskModalState={quickTaskModalState}
                fallbackQuickTaskProjectId={fallbackQuickTaskProjectId}
                onCloseQuickTaskModal={() =>
                    setQuickTaskModalState({
                        isOpen: false,
                        initialDate: null,
                        editingTask: null,
                        defaultProjectId: null,
                        defaultPhaseId: null,
                    })
                }
                onOpenQuickAdd={handleOpenQuickAdd}
                onSelectTaskForQuickModal={handleTaskClick}
                onQuickTaskProjectChange={setQuickTaskProjectId}
                onUnifiedSaveTask={handleUnifiedSaveTask}
                onQuickModalSaveTask={handleQuickModalSaveTask}
                onUnifiedDeleteTask={handleUnifiedDeleteTask}
                onOpenFullTaskModal={isDemoMode ? undefined : onSelectTask}
                dayModalState={dayModalState}
                onCloseDayModal={() => setDayModalDate(null)}
                onTaskContextMenu={handleTaskContextMenu}
                pendingDelay={pendingDelay}
                onClosePendingDelay={() => setPendingDelay(null)}
                onConfirmDelay={handleConfirmDelay}
                contextMenu={contextMenu}
                onCloseContextMenu={() => setContextMenu(null)}
                duplicateRequest={duplicateRequest}
                onOpenDuplicateModal={setDuplicateRequest}
                onCloseDuplicateModal={() => setDuplicateRequest(null)}
            />
            </div>
        </MotionConfig>
    );
};

export default ProjectCalendarView;
