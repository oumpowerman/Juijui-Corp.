import { useState, useEffect, useCallback, useMemo } from 'react';
import { addDays, format } from 'date-fns';
import { supabase } from '../lib/supabase';
import { Task } from '../types';
import {
    Project,
    ProjectExpense,
    ProjectExpenseType,
    ProjectMember,
    ProjectMemberRole,
    ProjectPhase,
    ProjectPhaseStatus,
    ProjectTemplate,
    ProjectTemplatePhaseItem,
} from '../types/project';
import { BUILT_IN_PROJECT_TEMPLATES } from '../constants/projectConstants';
import {
    createDemoProjectExpenses,
    createDemoProjectMembers,
    createDemoProjectPhases,
} from '../mocks/demoProjects';
import { getActiveOrgIdSync } from '../lib/tenantStorage';
import { useDemoSandbox } from '../context/DemoSandboxContext';
import { useToast } from '../context/ToastContext';

interface PhaseRow {
    id: string;
    org_id?: string;
    project_id: string;
    name: string;
    sort_order: number;
    target_date?: string | null;
    status: string;
    created_at?: string;
    updated_at?: string;
}

interface MemberRow {
    id: string;
    org_id?: string;
    project_id: string;
    user_id: string;
    role: string;
    created_at?: string;
}

interface ExpenseRow {
    id: string;
    org_id?: string;
    project_id: string;
    title: string;
    category: string;
    amount: number | string;
    expense_type: string;
    expense_date: string;
    vendor_name?: string | null;
    receipt_url?: string | null;
    notes?: string | null;
    created_by?: string | null;
    created_at?: string;
}

interface TemplateRow {
    id: string;
    org_id?: string;
    name: string;
    description?: string | null;
    category: string;
    default_color?: string | null;
    template_payload?: ProjectTemplatePhaseItem[] | null;
    created_at?: string;
}

const isMissingTableErr = (err: { code?: string; message?: string } | null | undefined): boolean => {
    if (!err) return false;
    return err.code === '42P01' || err.code === 'PGRST205';
};

export interface UseProjectWorkspaceOptions {
    activeProjectId: string | null;
    currentUserId?: string;
}

export const useProjectWorkspace = ({
    activeProjectId,
    currentUserId,
}: UseProjectWorkspaceOptions) => {
    const { isDemoMode } = useDemoSandbox();
    const { showToast } = useToast();
    const [activeOrgId, setActiveOrgId] = useState<string>(() => getActiveOrgIdSync());

    const [demoPhases, setDemoPhases] = useState<ProjectPhase[]>(() => createDemoProjectPhases());
    const [demoMembers, setDemoMembers] = useState<ProjectMember[]>(() =>
        createDemoProjectMembers(currentUserId)
    );
    const [demoExpenses, setDemoExpenses] = useState<ProjectExpense[]>(() =>
        createDemoProjectExpenses()
    );
    const [demoCustomTemplates, setDemoCustomTemplates] = useState<ProjectTemplate[]>([]);

    const [phases, setPhases] = useState<ProjectPhase[]>([]);
    const [members, setMembers] = useState<ProjectMember[]>([]);
    const [expenses, setExpenses] = useState<ProjectExpense[]>([]);
    const [customTemplates, setCustomTemplates] = useState<ProjectTemplate[]>([]);
    const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false);
    const [detailsError, setDetailsError] = useState<string | null>(null);
    const [isMissingEnterpriseTables, setIsMissingEnterpriseTables] = useState<boolean>(false);

    useEffect(() => {
        const handleSwitch = () => setActiveOrgId(getActiveOrgIdSync());
        window.addEventListener('org-workspace-switched', handleSwitch);
        return () => window.removeEventListener('org-workspace-switched', handleSwitch);
    }, []);

    // Load org custom templates once
    const fetchTemplates = useCallback(async () => {
        if (isDemoMode) return;
        try {
            const { data, error } = await supabase
                .from('project_templates')
                .select('*')
                .eq('org_id', activeOrgId)
                .is('deleted_at', null)
                .order('updated_at', { ascending: false })
                .limit(50);

            if (error) {
                if (isMissingTableErr(error)) setIsMissingEnterpriseTables(true);
                return;
            }
            const mapped: ProjectTemplate[] = ((data || []) as TemplateRow[]).map((row) => ({
                id: row.id,
                orgId: row.org_id,
                name: row.name,
                description: row.description || '',
                category: row.category || 'PRODUCT',
                defaultColor: row.default_color || '#A78BFA',
                isBuiltIn: false,
                phases: Array.isArray(row.template_payload) ? row.template_payload : [],
                createdAt: row.created_at ? new Date(row.created_at) : undefined,
            }));
            setCustomTemplates(mapped);
        } catch {
            // Non-blocking fallback to built-in templates
        }
    }, [activeOrgId, isDemoMode]);

    useEffect(() => {
        fetchTemplates();
    }, [fetchTemplates]);

    const allTemplates = useMemo<ProjectTemplate[]>(() => {
        const custom = isDemoMode ? demoCustomTemplates : customTemplates;
        return [...custom, ...BUILT_IN_PROJECT_TEMPLATES];
    }, [customTemplates, demoCustomTemplates, isDemoMode]);

    const fetchProjectDetails = useCallback(async () => {
        if (!activeProjectId) {
            setPhases([]);
            setMembers([]);
            setExpenses([]);
            setDetailsError(null);
            return;
        }
        if (isDemoMode) {
            setPhases(
                demoPhases
                    .filter((p) => p.projectId === activeProjectId)
                    .sort((a, b) => a.sortOrder - b.sortOrder)
            );
            setMembers(demoMembers.filter((m) => m.projectId === activeProjectId));
            setExpenses(
                demoExpenses
                    .filter((e) => e.projectId === activeProjectId)
                    .sort((a, b) => b.expenseDate.getTime() - a.expenseDate.getTime())
            );
            setDetailsError(null);
            return;
        }

        setIsLoadingDetails(true);
        setDetailsError(null);
        try {
            const [phasesRes, membersRes, expensesRes] = await Promise.all([
                supabase
                    .from('project_phases')
                    .select('*')
                    .eq('org_id', activeOrgId)
                    .eq('project_id', activeProjectId)
                    .is('deleted_at', null)
                    .order('sort_order', { ascending: true }),
                supabase
                    .from('project_members')
                    .select('*')
                    .eq('org_id', activeOrgId)
                    .eq('project_id', activeProjectId)
                    .order('created_at', { ascending: true }),
                supabase
                    .from('project_expenses')
                    .select('*')
                    .eq('org_id', activeOrgId)
                    .eq('project_id', activeProjectId)
                    .is('deleted_at', null)
                    .order('expense_date', { ascending: false }),
            ]);

            if (
                isMissingTableErr(phasesRes.error) ||
                isMissingTableErr(membersRes.error) ||
                isMissingTableErr(expensesRes.error)
            ) {
                setIsMissingEnterpriseTables(true);
                setPhases([]);
                setMembers([]);
                setExpenses([]);
                return;
            }

            if (phasesRes.error) throw phasesRes.error;
            if (membersRes.error) throw membersRes.error;
            if (expensesRes.error) throw expensesRes.error;

            setIsMissingEnterpriseTables(false);

            setPhases(
                ((phasesRes.data || []) as PhaseRow[]).map((r) => ({
                    id: r.id,
                    orgId: r.org_id,
                    projectId: r.project_id,
                    name: r.name,
                    sortOrder: r.sort_order ?? 0,
                    targetDate: r.target_date ? new Date(r.target_date) : null,
                    status: (r.status as ProjectPhaseStatus) || 'NOT_STARTED',
                    createdAt: r.created_at ? new Date(r.created_at) : undefined,
                    updatedAt: r.updated_at ? new Date(r.updated_at) : undefined,
                }))
            );

            setMembers(
                ((membersRes.data || []) as MemberRow[]).map((r) => ({
                    id: r.id,
                    orgId: r.org_id,
                    projectId: r.project_id,
                    userId: r.user_id,
                    role: (r.role as ProjectMemberRole) || 'MEMBER',
                    createdAt: r.created_at ? new Date(r.created_at) : undefined,
                }))
            );

            setExpenses(
                ((expensesRes.data || []) as ExpenseRow[]).map((r) => ({
                    id: r.id,
                    orgId: r.org_id,
                    projectId: r.project_id,
                    title: r.title,
                    category: r.category || 'OTHER',
                    amount: Number(r.amount || 0),
                    expenseType: (r.expense_type as ProjectExpenseType) || 'PAID',
                    expenseDate: r.expense_date ? new Date(r.expense_date) : new Date(),
                    vendorName: r.vendor_name || '',
                    receiptUrl: r.receipt_url || null,
                    notes: r.notes || '',
                    createdBy: r.created_by || null,
                    createdAt: r.created_at ? new Date(r.created_at) : undefined,
                }))
            );
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'ไม่สามารถโหลดรายละเอียดโปรเจกต์ได้';
            setDetailsError(msg);
        } finally {
            setIsLoadingDetails(false);
        }
    }, [activeOrgId, activeProjectId, demoExpenses, demoMembers, demoPhases, isDemoMode]);

    useEffect(() => {
        fetchProjectDetails();
    }, [fetchProjectDetails]);

    // --- Phases CRUD ---
    const addPhase = useCallback(
        async (
            projectId: string,
            name: string,
            targetDate?: Date | null,
            sortOrderOverride?: number
        ): Promise<ProjectPhase | null> => {
            const clean = name.trim();
            if (!clean) return null;
            const nextOrder =
                typeof sortOrderOverride === 'number' ? sortOrderOverride : phases.length;

            if (isDemoMode) {
                const created: ProjectPhase = {
                    id: `demo-phase-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    projectId,
                    name: clean,
                    sortOrder: nextOrder,
                    targetDate: targetDate || null,
                    status: 'NOT_STARTED',
                };
                setDemoPhases((prev) => [...prev, created]);
                return created;
            }

            const { data, error } = await supabase
                .from('project_phases')
                .insert({
                    org_id: activeOrgId,
                    project_id: projectId,
                    name: clean,
                    sort_order: nextOrder,
                    target_date: targetDate ? targetDate.toISOString() : null,
                    status: 'NOT_STARTED',
                    created_by: currentUserId || null,
                    updated_by: currentUserId || null,
                })
                .select('*')
                .single();

            if (error) {
                if (isMissingTableErr(error)) {
                    setIsMissingEnterpriseTables(true);
                    showToast(
                        'ยังไม่ได้รัน SQL Migration สร้างตาราง project_phases (20261213020000) จึงยังไม่สามารถบันทึกเฟสงานได้',
                        'error'
                    );
                } else {
                    showToast(error.message || 'เพิ่มเฟสงานไม่สำเร็จ', 'error');
                }
                return null;
            }
            const row = data as PhaseRow;
            const mapped: ProjectPhase = {
                id: row.id,
                orgId: row.org_id,
                projectId: row.project_id,
                name: row.name,
                sortOrder: row.sort_order ?? nextOrder,
                targetDate: row.target_date ? new Date(row.target_date) : null,
                status: (row.status as ProjectPhaseStatus) || 'NOT_STARTED',
            };
            if (projectId === activeProjectId) {
                setPhases((prev) => [...prev, mapped]);
            }
            return mapped;
        },
        [activeOrgId, activeProjectId, currentUserId, isDemoMode, phases.length, showToast]
    );

    const updatePhaseStatus = useCallback(
        async (phaseId: string, status: ProjectPhaseStatus) => {
            if (isDemoMode) {
                setDemoPhases((prev) => prev.map((p) => (p.id === phaseId ? { ...p, status } : p)));
                return;
            }
            setPhases((prev) => prev.map((p) => (p.id === phaseId ? { ...p, status } : p)));
            const { error } = await supabase
                .from('project_phases')
                .update({ status, updated_by: currentUserId || null })
                .eq('id', phaseId)
                .eq('org_id', activeOrgId);
            if (error) {
                showToast(error.message || 'อัปเดตสถานะเฟสไม่สำเร็จ', 'error');
                await fetchProjectDetails();
            }
        },
        [activeOrgId, currentUserId, fetchProjectDetails, isDemoMode, showToast]
    );

    const deletePhase = useCallback(
        async (phaseId: string) => {
            if (isDemoMode) {
                setDemoPhases((prev) => prev.filter((p) => p.id !== phaseId));
                return;
            }
            setPhases((prev) => prev.filter((p) => p.id !== phaseId));
            const { error } = await supabase
                .from('project_phases')
                .update({ deleted_at: new Date().toISOString(), updated_by: currentUserId || null })
                .eq('id', phaseId)
                .eq('org_id', activeOrgId);
            if (error) {
                showToast(error.message || 'ลบเฟสงานไม่สำเร็จ', 'error');
                await fetchProjectDetails();
            }
        },
        [activeOrgId, currentUserId, fetchProjectDetails, isDemoMode, showToast]
    );

    // --- Members CRUD ---
    const upsertMember = useCallback(
        async (projectId: string, userId: string, role: ProjectMemberRole) => {
            if (!userId) return;
            if (isDemoMode) {
                setDemoMembers((prev) => {
                    const existing = prev.find((m) => m.projectId === projectId && m.userId === userId);
                    if (existing) {
                        return prev.map((m) => (m.id === existing.id ? { ...m, role } : m));
                    }
                    return [
                        ...prev,
                        { id: `demo-mem-${Date.now()}`, projectId, userId, role },
                    ];
                });
                return;
            }

            const { data, error } = await supabase
                .from('project_members')
                .upsert(
                    {
                        org_id: activeOrgId,
                        project_id: projectId,
                        user_id: userId,
                        role,
                        updated_by: currentUserId || null,
                    },
                    { onConflict: 'project_id,user_id' }
                )
                .select('*')
                .single();

            if (error) {
                if (isMissingTableErr(error)) {
                    setIsMissingEnterpriseTables(true);
                    showToast(
                        'ยังไม่ได้รัน SQL Migration สร้างตาราง project_members (20261213020000) จึงยังไม่สามารถบันทึกทีมโปรเจกต์ได้',
                        'error'
                    );
                } else {
                    showToast(error.message || 'อัปเดตสมาชิกโปรเจกต์ไม่สำเร็จ', 'error');
                }
                return;
            }
            const row = data as MemberRow;
            const mapped: ProjectMember = {
                id: row.id,
                orgId: row.org_id,
                projectId: row.project_id,
                userId: row.user_id,
                role: (row.role as ProjectMemberRole) || 'MEMBER',
            };
            setMembers((prev) => {
                const filtered = prev.filter((m) => m.userId !== userId);
                return [...filtered, mapped];
            });
        },
        [activeOrgId, currentUserId, isDemoMode, showToast]
    );

    const removeMember = useCallback(
        async (memberId: string) => {
            if (isDemoMode) {
                setDemoMembers((prev) => prev.filter((m) => m.id !== memberId));
                return;
            }
            setMembers((prev) => prev.filter((m) => m.id !== memberId));
            const { error } = await supabase
                .from('project_members')
                .delete()
                .eq('id', memberId)
                .eq('org_id', activeOrgId);
            if (error) {
                showToast(error.message || 'นำสมาชิกออกไม่สำเร็จ', 'error');
                await fetchProjectDetails();
            }
        },
        [activeOrgId, fetchProjectDetails, isDemoMode, showToast]
    );

    // --- Expenses CRUD ---
    const addExpense = useCallback(
        async (input: {
            projectId: string;
            title: string;
            category: string;
            amount: number;
            expenseType: ProjectExpenseType;
            expenseDate: Date;
            vendorName?: string;
            notes?: string;
        }) => {
            const cleanTitle = input.title.trim();
            if (!cleanTitle || input.amount < 0) return null;

            if (isDemoMode) {
                const created: ProjectExpense = {
                    id: `demo-exp-${Date.now()}`,
                    projectId: input.projectId,
                    title: cleanTitle,
                    category: input.category,
                    amount: input.amount,
                    expenseType: input.expenseType,
                    expenseDate: input.expenseDate,
                    vendorName: input.vendorName?.trim() || '',
                    notes: input.notes?.trim() || '',
                    createdBy: currentUserId || null,
                };
                setDemoExpenses((prev) => [created, ...prev]);
                showToast('บันทึกรายการงบประมาณแล้ว (โหมดทดลอง)', 'success');
                return created;
            }

            const { data, error } = await supabase
                .from('project_expenses')
                .insert({
                    org_id: activeOrgId,
                    project_id: input.projectId,
                    title: cleanTitle,
                    category: input.category,
                    amount: input.amount,
                    expense_type: input.expenseType,
                    expense_date: format(input.expenseDate, 'yyyy-MM-dd'),
                    vendor_name: input.vendorName?.trim() || '',
                    notes: input.notes?.trim() || '',
                    created_by: currentUserId || null,
                    updated_by: currentUserId || null,
                })
                .select('*')
                .single();

            if (error) {
                if (isMissingTableErr(error)) {
                    setIsMissingEnterpriseTables(true);
                    showToast(
                        'ยังไม่ได้รัน SQL Migration สร้างตาราง project_expenses (20261213020000) จึงยังไม่สามารถบันทึกรายจ่ายได้',
                        'error'
                    );
                } else {
                    showToast(error.message || 'บันทึกรายจ่ายโปรเจกต์ไม่สำเร็จ', 'error');
                }
                return null;
            }
            const row = data as ExpenseRow;
            const mapped: ProjectExpense = {
                id: row.id,
                orgId: row.org_id,
                projectId: row.project_id,
                title: row.title,
                category: row.category,
                amount: Number(row.amount || 0),
                expenseType: (row.expense_type as ProjectExpenseType) || 'PAID',
                expenseDate: new Date(row.expense_date),
                vendorName: row.vendor_name || '',
                notes: row.notes || '',
            };
            setExpenses((prev) => [mapped, ...prev]);
            showToast('บันทึกรายการค่าใช้จ่ายแล้ว', 'success');
            return mapped;
        },
        [activeOrgId, currentUserId, isDemoMode, showToast]
    );

    const deleteExpense = useCallback(
        async (expenseId: string) => {
            if (isDemoMode) {
                setDemoExpenses((prev) => prev.filter((e) => e.id !== expenseId));
                return;
            }
            setExpenses((prev) => prev.filter((e) => e.id !== expenseId));
            const { error } = await supabase
                .from('project_expenses')
                .update({ deleted_at: new Date().toISOString(), updated_by: currentUserId || null })
                .eq('id', expenseId)
                .eq('org_id', activeOrgId);
            if (error) {
                showToast(error.message || 'ลบรายการค่าใช้จ่ายไม่สำเร็จ', 'error');
                await fetchProjectDetails();
            }
        },
        [activeOrgId, currentUserId, fetchProjectDetails, isDemoMode, showToast]
    );

    // --- Templates: Apply & Save ---
    const applyTemplateToProject = useCallback(
        async (
            project: Project,
            template: ProjectTemplate,
            anchorStartDate: Date,
            onSaveTask: (
                task: Task & { _isNewImport?: boolean; _silentToast?: boolean }
            ) => Promise<boolean | void> | void
        ) => {
            let previousTaskId: string | null = null;
            let createdTasks = 0;

            for (let pIdx = 0; pIdx < template.phases.length; pIdx++) {
                const tplPhase = template.phases[pIdx];
                const targetDate =
                    typeof tplPhase.targetOffsetDays === 'number'
                        ? addDays(anchorStartDate, tplPhase.targetOffsetDays)
                        : null;
                const createdPhase = await addPhase(project.id, tplPhase.name, targetDate, pIdx);

                for (const tplTask of tplPhase.tasks) {
                    const startDate = addDays(anchorStartDate, tplTask.startOffsetDays);
                    const endDate = addDays(startDate, Math.max(0, tplTask.durationDays - 1));
                    const newTaskId = crypto.randomUUID();
                    const taskPayload: Task & { _isNewImport?: boolean; _silentToast?: boolean } = {
                        id: newTaskId,
                        type: 'TASK',
                        title: tplTask.title,
                        description: tplTask.description || '',
                        status: 'TODO',
                        priority: tplTask.priority || 'MEDIUM',
                        tags: [],
                        startDate,
                        endDate,
                        assigneeIds: project.ownerId
                            ? [project.ownerId]
                            : currentUserId
                              ? [currentUserId]
                              : [],
                        projectId: project.id,
                        phaseId: createdPhase?.id || null,
                        dependsOnTaskId: tplTask.dependsOnPrevTask ? previousTaskId : null,
                        isMilestone: Boolean(tplTask.isMilestone),
                        workstream: tplTask.workstream || 'GENERAL',
                        checklistItems: (tplTask.defaultChecklist || []).map((label) => ({
                            id: crypto.randomUUID(),
                            label,
                            isDone: false,
                        })),
                        showOnBoard: true,
                        isUnscheduled: false,
                        _isNewImport: true,
                        _silentToast: true,
                    };
                    const saved = await onSaveTask(taskPayload);
                    if (saved !== false) {
                        previousTaskId = newTaskId;
                        createdTasks++;
                    }
                }
            }

            if (createdTasks > 0) {
                showToast(
                    `สร้างเฟสและขั้นตอนงานจากเทมเพลต "${template.name}" (${createdTasks} งาน) แล้ว`,
                    'success'
                );
            }
        },
        [addPhase, currentUserId, showToast]
    );

    const saveProjectAsTemplate = useCallback(
        async (project: Project, projectPhases: ProjectPhase[], projectTasks: Task[]) => {
            const baseStart = project.startDate ? new Date(project.startDate) : new Date();
            const phaseTasksMap = new Map<string, Task[]>();
            const ungrouped: Task[] = [];

            projectTasks.forEach((t) => {
                if (t.phaseId) {
                    const list = phaseTasksMap.get(t.phaseId) || [];
                    list.push(t);
                    phaseTasksMap.set(t.phaseId, list);
                } else {
                    ungrouped.push(t);
                }
            });

            const sortChronological = (list: Task[]) =>
                [...list].sort(
                    (a, b) =>
                        new Date(a.startDate || baseStart).getTime() -
                        new Date(b.startDate || baseStart).getTime()
                );

            const buildTaskTemplate = (t: Task, idx: number) => {
                const s = new Date(t.startDate || baseStart);
                const e = new Date(t.endDate || s);
                const offset = Math.round((s.getTime() - baseStart.getTime()) / 86400000);
                const dur = Math.max(1, Math.round((e.getTime() - s.getTime()) / 86400000) + 1);
                return {
                    title: t.title,
                    description: t.description || '',
                    startOffsetDays: offset,
                    durationDays: dur,
                    priority: t.priority || 'MEDIUM',
                    isMilestone: Boolean(t.isMilestone),
                    dependsOnPrevTask: Boolean(t.dependsOnTaskId) || idx > 0,
                    workstream: t.workstream || (t.type === 'CONTENT' ? 'CONTENT_ADS' : 'GENERAL'),
                    defaultChecklist: (t.checklistItems || []).map((item) => item.label).filter(Boolean),
                };
            };

            const templatePhases: ProjectTemplatePhaseItem[] = projectPhases.map((ph) => ({
                name: ph.name,
                ...(ph.targetDate
                    ? {
                          targetOffsetDays: Math.round(
                              (new Date(ph.targetDate).getTime() - baseStart.getTime()) / 86400000
                          ),
                      }
                    : {}),
                tasks: sortChronological(phaseTasksMap.get(ph.id) || []).map(buildTaskTemplate),
            }));

            if (ungrouped.length > 0 || templatePhases.length === 0) {
                templatePhases.push({
                    name: '01. Main Milestones',
                    tasks: sortChronological(ungrouped).map(buildTaskTemplate),
                });
            }

            const tplName = `${project.name} (Template)`;

            if (isDemoMode) {
                const created: ProjectTemplate = {
                    id: `demo-tpl-${Date.now()}`,
                    name: tplName,
                    description: project.description || '',
                    category: project.category,
                    defaultColor: project.color,
                    isBuiltIn: false,
                    phases: templatePhases,
                };
                setDemoCustomTemplates((prev) => [created, ...prev]);
                showToast(`บันทึกเป็นเทมเพลต "${tplName}" แล้ว (โหมดทดลอง)`, 'success');
                return created;
            }

            const { data, error } = await supabase
                .from('project_templates')
                .insert({
                    org_id: activeOrgId,
                    name: tplName,
                    description: project.description || '',
                    category: project.category,
                    default_color: project.color,
                    template_payload: templatePhases,
                    created_by: currentUserId || null,
                    updated_by: currentUserId || null,
                })
                .select('*')
                .single();

            if (error) {
                showToast(error.message || 'บันทึกเทมเพลตไม่สำเร็จ', 'error');
                return null;
            }
            const row = data as TemplateRow;
            const created: ProjectTemplate = {
                id: row.id,
                orgId: row.org_id,
                name: row.name,
                description: row.description || '',
                category: row.category,
                defaultColor: row.default_color || '#A78BFA',
                isBuiltIn: false,
                phases: Array.isArray(row.template_payload) ? row.template_payload : [],
            };
            setCustomTemplates((prev) => [created, ...prev]);
            showToast(`บันทึกเทมเพลต "${tplName}" เรียบร้อยแล้ว`, 'success');
            return created;
        },
        [activeOrgId, currentUserId, isDemoMode, showToast]
    );

    return {
        phases,
        members,
        expenses,
        templates: allTemplates,
        isLoadingDetails,
        detailsError,
        isMissingEnterpriseTables,
        refreshDetails: fetchProjectDetails,
        addPhase,
        updatePhaseStatus,
        deletePhase,
        upsertMember,
        removeMember,
        addExpense,
        deleteExpense,
        applyTemplateToProject,
        saveProjectAsTemplate,
    };
};
