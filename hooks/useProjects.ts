import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { format } from 'date-fns';
import { supabase } from '../lib/supabase';
import { Priority } from '../types';
import {
    Project,
    ProjectCustomSpec,
    ProjectExternalLink,
    ProjectFormInput,
    ProjectHealthStatus,
    ProjectStatus,
} from '../types/project';
import { DEFAULT_PROJECT_COLOR } from '../constants/projectConstants';
import { createDemoProjects } from '../mocks/demoProjects';
import { getActiveOrgIdSync, getOrgChannelName, getOrgRealtimeFilter, getOrgStoragePath } from '../lib/tenantStorage';
import { compressImage } from '../lib/imageUtils';
import { useToast } from '../context/ToastContext';
import { useDemoSandbox } from '../context/DemoSandboxContext';

const PROJECTS_PAGE_SIZE = 30;

interface ProjectRow {
    id: string;
    org_id?: string | null;
    code?: string | null;
    name: string;
    description?: string | null;
    category: string;
    status: string;
    priority?: string | null;
    health_status?: string | null;
    color?: string | null;
    thumbnail_url?: string | null;
    owner_id?: string | null;
    start_date?: string | null;
    target_launch_date?: string | null;
    budget_amount?: number | string | null;
    currency?: string | null;
    client_id?: string | null;
    client_name?: string | null;
    vendor_name?: string | null;
    vendor_contact?: string | null;
    external_links?: ProjectExternalLink[] | null;
    custom_specs?: ProjectCustomSpec[] | null;
    progress_override?: number | null;
    is_pinned?: boolean | null;
    version?: number | null;
    created_by?: string | null;
    updated_by?: string | null;
    created_at?: string | null;
    updated_at?: string | null;
    deleted_at?: string | null;
}

const parseDateOnly = (value?: string | null): Date | null => {
    if (!value) return null;
    const parts = value.slice(0, 10).split('-');
    if (parts.length !== 3) return null;
    const y = Number(parts[0]);
    const m = Number(parts[1]);
    const d = Number(parts[2]);
    if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d)) return null;
    return new Date(y, m - 1, d);
};

const formatDateOnly = (date?: Date | null): string | null => {
    if (!date) return null;
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return null;
    return format(d, 'yyyy-MM-dd');
};

const isMissingEnterpriseColumnError = (err: { code?: string; message?: string } | null | undefined): boolean => {
    if (!err) return false;
    return (
        err.code === '42703' ||
        err.code === 'PGRST204' ||
        Boolean(
            err.message &&
                (err.message.includes('thumbnail_url') ||
                    err.message.includes('health_status') ||
                    err.message.includes('budget_amount') ||
                    err.message.includes('external_links') ||
                    err.message.includes('custom_specs') ||
                    err.message.includes('vendor_name') ||
                    err.message.includes('client_id') ||
                    err.message.includes('client_name') ||
                    err.message.includes('progress_override') ||
                    err.message.includes('priority'))
        )
    );
};

const stripEnterpriseFields = (payload: Record<string, unknown>): Record<string, unknown> => {
    const {
        priority: _p,
        health_status: _hs,
        budget_amount: _ba,
        currency: _cur,
        client_id: _cid,
        client_name: _cn,
        vendor_name: _vn,
        vendor_contact: _vc,
        external_links: _el,
        custom_specs: _cs,
        progress_override: _po,
        ...rest
    } = payload;
    return rest;
};

const mapRowToProject = (row: ProjectRow): Project => ({
    id: row.id,
    orgId: row.org_id || undefined,
    code: row.code || null,
    name: row.name,
    description: row.description || '',
    category: row.category || 'PRODUCT',
    status: (row.status as ProjectStatus) || 'ACTIVE',
    priority: (row.priority as Priority) || 'MEDIUM',
    healthStatus: (row.health_status as ProjectHealthStatus) || 'ON_TRACK',
    color: row.color || DEFAULT_PROJECT_COLOR,
    thumbnailUrl: row.thumbnail_url || null,
    ownerId: row.owner_id || null,
    startDate: parseDateOnly(row.start_date),
    targetLaunchDate: parseDateOnly(row.target_launch_date),
    budgetAmount: row.budget_amount != null ? Number(row.budget_amount) : 0,
    currency: row.currency || 'THB',
    clientId: row.client_id || null,
    clientName: row.client_name || '',
    vendorName: row.vendor_name || '',
    vendorContact: row.vendor_contact || '',
    externalLinks: Array.isArray(row.external_links) ? row.external_links : [],
    customSpecs: Array.isArray(row.custom_specs) ? row.custom_specs : [],
    progressOverride:
        typeof row.progress_override === 'number' ? row.progress_override : null,
    isPinned: Boolean(row.is_pinned),
    version: typeof row.version === 'number' ? row.version : 1,
    createdBy: row.created_by || null,
    updatedBy: row.updated_by || null,
    createdAt: row.created_at ? new Date(row.created_at) : undefined,
    updatedAt: row.updated_at ? new Date(row.updated_at) : undefined,
    deletedAt: row.deleted_at ? new Date(row.deleted_at) : null,
});

const isMissingProjectsTableError = (err: { code?: string; message?: string } | null | undefined): boolean => {
    if (!err) return false;
    return (
        err.code === '42P01' ||
        err.code === 'PGRST205' ||
        Boolean(err.message && err.message.toLowerCase().includes('public.projects'))
    );
};

export interface UseProjectsOptions {
    currentUserId?: string;
    searchQuery?: string;
    categoryFilter?: string;
    statusFilter?: ProjectStatus | 'ALL';
    includeArchived?: boolean;
}

export interface UseProjectsReturn {
    projects: Project[];
    pinnedProjects: Project[];
    projectById: Map<string, Project>;
    totalCount: number;
    hasMore: boolean;
    isLoading: boolean;
    isLoadingMore: boolean;
    error: string | null;
    isMissingTable: boolean;
    loadMore: () => Promise<void>;
    refresh: () => Promise<void>;
    ensureProjectsLoaded: (ids: string[]) => Promise<void>;
    createProject: (input: ProjectFormInput) => Promise<Project | null>;
    updateProject: (id: string, input: Partial<ProjectFormInput>) => Promise<Project | null>;
    uploadProjectThumbnail: (file: File, projectId?: string) => Promise<string | null>;
    updateProjectThumbnail: (projectId: string, file: File) => Promise<string | null>;
    togglePinProject: (project: Project) => Promise<boolean>;
    archiveProject: (project: Project) => Promise<boolean>;
    softDeleteProject: (project: Project) => Promise<boolean>;
}

export const useProjects = ({
    currentUserId,
    searchQuery = '',
    categoryFilter = 'ALL',
    statusFilter = 'ALL',
    includeArchived = false,
}: UseProjectsOptions = {}): UseProjectsReturn => {
    const { showToast } = useToast();
    const { isDemoMode } = useDemoSandbox();

    const [activeOrgId, setActiveOrgId] = useState<string>(() => getActiveOrgIdSync());
    const [demoProjects, setDemoProjects] = useState<Project[]>(() => createDemoProjects(currentUserId));

    const [projects, setProjects] = useState<Project[]>([]);
    const [pinnedProjects, setPinnedProjects] = useState<Project[]>([]);
    const [hydratedById, setHydratedById] = useState<Record<string, Project>>({});
    const [totalCount, setTotalCount] = useState<number>(0);
    const [pageOffset, setPageOffset] = useState<number>(0);

    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [isMissingTable, setIsMissingTable] = useState<boolean>(false);

    const requestSeqRef = useRef<number>(0);
    const hydratedByIdRef = useRef<Record<string, Project>>({});
    const demoProjectsRef = useRef<Project[]>(demoProjects);

    useEffect(() => {
        hydratedByIdRef.current = hydratedById;
    }, [hydratedById]);

    useEffect(() => {
        demoProjectsRef.current = demoProjects;
    }, [demoProjects]);

    // Reset state on workspace switch
    useEffect(() => {
        const handleOrgSwitch = () => {
            const nextOrgId = getActiveOrgIdSync();
            setActiveOrgId(nextOrgId);
            setProjects([]);
            setPinnedProjects([]);
            setHydratedById({});
            setTotalCount(0);
            setPageOffset(0);
            setError(null);
            setIsMissingTable(false);
        };
        window.addEventListener('org-workspace-switched', handleOrgSwitch);
        return () => window.removeEventListener('org-workspace-switched', handleOrgSwitch);
    }, []);

    // Re-seed demo projects when entering demo mode
    useEffect(() => {
        if (isDemoMode) {
            setDemoProjects(createDemoProjects(currentUserId));
            setError(null);
            setIsMissingTable(false);
            setIsLoading(false);
        }
    }, [isDemoMode, currentUserId]);

    const fetchPinnedProjects = useCallback(async () => {
        if (isDemoMode) return;
        try {
            const { data, error: fetchError } = await supabase
                .from('projects')
                .select('*')
                .eq('org_id', activeOrgId)
                .is('deleted_at', null)
                .eq('is_pinned', true)
                .neq('status', 'ARCHIVED')
                .order('updated_at', { ascending: false })
                .limit(50);

            if (fetchError) {
                if (isMissingProjectsTableError(fetchError)) {
                    setIsMissingTable(true);
                }
                return;
            }

            const mapped = ((data || []) as ProjectRow[]).map(mapRowToProject);
            setPinnedProjects(mapped);
        } catch {
            // Non-blocking for pinned subset
        }
    }, [activeOrgId, isDemoMode]);

    const fetchProjectsPage = useCallback(
        async (offset: number, append: boolean) => {
            if (isDemoMode) {
                setIsLoading(false);
                setIsLoadingMore(false);
                return;
            }

            const reqId = ++requestSeqRef.current;
            if (append) {
                setIsLoadingMore(true);
            } else {
                setIsLoading(true);
            }

            try {
                let query = supabase
                    .from('projects')
                    .select('*', { count: 'exact' })
                    .eq('org_id', activeOrgId)
                    .is('deleted_at', null);

                const trimmedSearch = searchQuery.trim();
                if (trimmedSearch) {
                    const escaped = trimmedSearch.replace(/[%_,]/g, '');
                    if (escaped) {
                        query = query.or(`name.ilike.%${escaped}%,code.ilike.%${escaped}%`);
                    }
                }

                if (categoryFilter && categoryFilter !== 'ALL') {
                    query = query.eq('category', categoryFilter);
                }

                if (statusFilter && statusFilter !== 'ALL') {
                    query = query.eq('status', statusFilter);
                } else if (!includeArchived) {
                    query = query.neq('status', 'ARCHIVED');
                }

                const { data, error: fetchError, count } = await query
                    .order('is_pinned', { ascending: false })
                    .order('updated_at', { ascending: false })
                    .range(offset, offset + PROJECTS_PAGE_SIZE - 1);

                if (reqId !== requestSeqRef.current) return;

                if (fetchError) {
                    if (isMissingProjectsTableError(fetchError)) {
                        setIsMissingTable(true);
                        setError('ยังไม่ได้รัน SQL Migration สำหรับตาราง public.projects บนฐานข้อมูล');
                    } else {
                        setError(fetchError.message || 'ไม่สามารถโหลดรายการโปรเจกต์ได้');
                    }
                    return;
                }

                const mapped = ((data || []) as ProjectRow[]).map(mapRowToProject);
                setError(null);
                setIsMissingTable(false);
                setTotalCount(typeof count === 'number' ? count : offset + mapped.length);
                setPageOffset(offset + mapped.length);

                setProjects((prev) => {
                    if (!append) return mapped;
                    const seen = new Set(prev.map((p) => p.id));
                    const next = [...prev];
                    mapped.forEach((p) => {
                        if (!seen.has(p.id)) {
                            seen.add(p.id);
                            next.push(p);
                        }
                    });
                    return next;
                });
            } catch (err) {
                if (reqId !== requestSeqRef.current) return;
                const message = err instanceof Error ? err.message : 'ไม่สามารถโหลดรายการโปรเจกต์ได้';
                setError(message);
            } finally {
                if (reqId === requestSeqRef.current) {
                    setIsLoading(false);
                    setIsLoadingMore(false);
                }
            }
        },
        [activeOrgId, categoryFilter, includeArchived, isDemoMode, searchQuery, statusFilter]
    );

    useEffect(() => {
        if (isDemoMode) return;
        fetchProjectsPage(0, false);
    }, [fetchProjectsPage, isDemoMode]);

    useEffect(() => {
        if (isDemoMode) return;
        fetchPinnedProjects();
    }, [fetchPinnedProjects, isDemoMode]);

    // Realtime subscription scoped strictly to active organization
    useEffect(() => {
        if (isDemoMode || isMissingTable) return;

        const channel = supabase
            .channel(getOrgChannelName('projects-calendar', activeOrgId))
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'projects',
                    filter: getOrgRealtimeFilter(activeOrgId),
                },
                () => {
                    fetchProjectsPage(0, false);
                    fetchPinnedProjects();
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [activeOrgId, fetchPinnedProjects, fetchProjectsPage, isDemoMode, isMissingTable]);

    const ensureProjectsLoaded = useCallback(
        async (ids: string[]) => {
            if (isDemoMode || isMissingTable || ids.length === 0) return;

            const knownIds = new Set<string>([
                ...projects.map((p) => p.id),
                ...pinnedProjects.map((p) => p.id),
                ...Object.keys(hydratedByIdRef.current),
            ]);
            const missingIds = Array.from(new Set(ids.filter((id) => Boolean(id) && !knownIds.has(id))));
            if (missingIds.length === 0) return;

            try {
                const { data, error: fetchError } = await supabase
                    .from('projects')
                    .select('*')
                    .eq('org_id', activeOrgId)
                    .in('id', missingIds.slice(0, 100));

                if (fetchError || !data) return;

                const mapped = (data as ProjectRow[]).map(mapRowToProject);
                if (mapped.length === 0) return;

                setHydratedById((prev) => {
                    const next = { ...prev };
                    mapped.forEach((p) => {
                        next[p.id] = p;
                    });
                    return next;
                });
            } catch {
                // Silent fallback; UI displays generic label if project missing
            }
        },
        [activeOrgId, isDemoMode, isMissingTable, pinnedProjects, projects]
    );

    // Filtered demo list when in Sandbox Demo Mode
    const filteredDemoProjects = useMemo(() => {
        if (!isDemoMode) return [];
        const q = searchQuery.trim().toLowerCase();
        return demoProjects
            .filter((p) => {
                if (!includeArchived && p.status === 'ARCHIVED') return false;
                if (categoryFilter && categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
                if (statusFilter && statusFilter !== 'ALL' && p.status !== statusFilter) return false;
                if (q) {
                    const inName = p.name.toLowerCase().includes(q);
                    const inCode = (p.code || '').toLowerCase().includes(q);
                    if (!inName && !inCode) return false;
                }
                return true;
            })
            .sort((a, b) => Number(b.isPinned) - Number(a.isPinned));
    }, [categoryFilter, demoProjects, includeArchived, isDemoMode, searchQuery, statusFilter]);

    const effectiveProjects = isDemoMode ? filteredDemoProjects : projects;
    const effectivePinned = useMemo(
        () =>
            isDemoMode
                ? demoProjects.filter((p) => p.isPinned && p.status !== 'ARCHIVED')
                : pinnedProjects,
        [demoProjects, isDemoMode, pinnedProjects]
    );

    const projectById = useMemo(() => {
        const map = new Map<string, Project>();
        if (isDemoMode) {
            demoProjects.forEach((p) => map.set(p.id, p));
            return map;
        }
        Object.values(hydratedById).forEach((p) => map.set(p.id, p));
        pinnedProjects.forEach((p) => map.set(p.id, p));
        projects.forEach((p) => map.set(p.id, p));
        return map;
    }, [demoProjects, hydratedById, isDemoMode, pinnedProjects, projects]);

    const effectiveTotalCount = isDemoMode ? filteredDemoProjects.length : totalCount;
    const hasMore = !isDemoMode && projects.length < totalCount;

    const loadMore = useCallback(async () => {
        if (!hasMore || isLoadingMore || isDemoMode) return;
        await fetchProjectsPage(pageOffset, true);
    }, [fetchProjectsPage, hasMore, isDemoMode, isLoadingMore, pageOffset]);

    const refresh = useCallback(async () => {
        if (isDemoMode) return;
        await Promise.all([fetchProjectsPage(0, false), fetchPinnedProjects()]);
    }, [fetchPinnedProjects, fetchProjectsPage, isDemoMode]);

    const createProject = useCallback(
        async (input: ProjectFormInput): Promise<Project | null> => {
            const cleanName = input.name.trim();
            if (!cleanName) return null;
            const cleanCode = input.code?.trim().toUpperCase() || null;

            if (isDemoMode) {
                const now = new Date();
                const created: Project = {
                    id: `demo-proj-${Date.now()}`,
                    code: cleanCode,
                    name: cleanName,
                    description: input.description?.trim() || '',
                    category: input.category || 'PRODUCT',
                    status: input.status || 'ACTIVE',
                    priority: input.priority || 'MEDIUM',
                    healthStatus: input.healthStatus || 'ON_TRACK',
                    color: input.color || DEFAULT_PROJECT_COLOR,
                    thumbnailUrl: input.thumbnailUrl || null,
                    ownerId: input.ownerId || currentUserId || null,
                    startDate: input.startDate || null,
                    targetLaunchDate: input.targetLaunchDate || null,
                    budgetAmount: Number(input.budgetAmount || 0),
                    currency: input.currency || 'THB',
                    clientId: input.clientId || null,
                    clientName: input.clientName?.trim() || '',
                    vendorName: input.vendorName?.trim() || '',
                    vendorContact: input.vendorContact?.trim() || '',
                    externalLinks: Array.isArray(input.externalLinks) ? input.externalLinks : [],
                    customSpecs: Array.isArray(input.customSpecs) ? input.customSpecs : [],
                    progressOverride: input.progressOverride ?? null,
                    isPinned: Boolean(input.isPinned),
                    createdAt: now,
                    updatedAt: now,
                };
                setDemoProjects((prev) => [created, ...prev]);
                showToast(`สร้างโปรเจกต์ "${created.name}" แล้ว (โหมดทดลอง)`, 'success');
                return created;
            }

            try {
                const payload: Record<string, unknown> = {
                    org_id: activeOrgId,
                    code: cleanCode,
                    name: cleanName,
                    description: input.description?.trim() || null,
                    category: input.category || 'PRODUCT',
                    status: input.status || 'ACTIVE',
                    priority: input.priority || 'MEDIUM',
                    health_status: input.healthStatus || 'ON_TRACK',
                    color: input.color || DEFAULT_PROJECT_COLOR,
                    ...(input.thumbnailUrl ? { thumbnail_url: input.thumbnailUrl } : {}),
                    owner_id: input.ownerId || currentUserId || null,
                    start_date: formatDateOnly(input.startDate),
                    target_launch_date: formatDateOnly(input.targetLaunchDate),
                    budget_amount: Number(input.budgetAmount || 0),
                    currency: input.currency || 'THB',
                    client_id: input.clientId || null,
                    client_name: input.clientName?.trim() || '',
                    vendor_name: input.vendorName?.trim() || '',
                    vendor_contact: input.vendorContact?.trim() || '',
                    external_links: Array.isArray(input.externalLinks) ? input.externalLinks : [],
                    custom_specs: Array.isArray(input.customSpecs) ? input.customSpecs : [],
                    progress_override:
                        typeof input.progressOverride === 'number' ? input.progressOverride : null,
                    is_pinned: Boolean(input.isPinned),
                    created_by: currentUserId || null,
                    updated_by: currentUserId || null,
                };

                let { data, error: insertError } = await supabase
                    .from('projects')
                    .insert(payload)
                    .select('*')
                    .single();

                if (insertError && isMissingEnterpriseColumnError(insertError)) {
                    if (insertError.message?.includes('custom_specs') && 'custom_specs' in payload) {
                        const { custom_specs: _omittedSpecs, ...withoutSpecs } = payload;
                        const specRetry = await supabase
                            .from('projects')
                            .insert(withoutSpecs)
                            .select('*')
                            .single();
                        data = specRetry.data;
                        insertError = specRetry.error;
                    }
                    if (insertError && isMissingEnterpriseColumnError(insertError)) {
                        const legacyPayload = stripEnterpriseFields(payload);
                        if (insertError.message?.includes('thumbnail_url')) {
                            delete legacyPayload.thumbnail_url;
                        }
                        const retry = await supabase
                            .from('projects')
                            .insert(legacyPayload)
                            .select('*')
                            .single();
                        data = retry.data;
                        insertError = retry.error;
                    }
                }

                if (insertError) throw insertError;

                const created = mapRowToProject(data as ProjectRow);
                setProjects((prev) => [created, ...prev]);
                setTotalCount((c) => c + 1);
                if (created.isPinned) {
                    setPinnedProjects((prev) => [created, ...prev]);
                }
                showToast(`สร้างโปรเจกต์ "${created.name}" เรียบร้อยแล้ว`, 'success');
                return created;
            } catch (err) {
                const msg =
                    err && typeof err === 'object' && 'code' in err && err.code === '23505'
                        ? 'รหัสโปรเจกต์ (Code) นี้ถูกใช้งานแล้วในองค์กร'
                        : err instanceof Error
                          ? err.message
                          : 'สร้างโปรเจกต์ไม่สำเร็จ';
                showToast(msg, 'error');
                return null;
            }
        },
        [activeOrgId, currentUserId, isDemoMode, showToast]
    );

    const updateProject = useCallback(
        async (id: string, input: Partial<ProjectFormInput>): Promise<Project | null> => {
            if (isDemoMode) {
                const existing = demoProjectsRef.current.find((p) => p.id === id);
                if (!existing) return null;
                const updatedResult: Project = {
                    ...existing,
                    name: input.name !== undefined ? input.name.trim() : existing.name,
                    code:
                        input.code !== undefined
                            ? input.code.trim().toUpperCase() || null
                            : existing.code,
                    description:
                        input.description !== undefined
                            ? input.description.trim()
                            : existing.description,
                    category: input.category !== undefined ? input.category : existing.category,
                    status: input.status !== undefined ? input.status : existing.status,
                    priority: input.priority !== undefined ? input.priority : existing.priority,
                    healthStatus:
                        input.healthStatus !== undefined
                            ? input.healthStatus
                            : existing.healthStatus,
                    color: input.color !== undefined ? input.color : existing.color,
                    thumbnailUrl:
                        input.thumbnailUrl !== undefined
                            ? input.thumbnailUrl
                            : existing.thumbnailUrl,
                    ownerId: input.ownerId !== undefined ? input.ownerId : existing.ownerId,
                    startDate: input.startDate !== undefined ? input.startDate : existing.startDate,
                    targetLaunchDate:
                        input.targetLaunchDate !== undefined
                            ? input.targetLaunchDate
                            : existing.targetLaunchDate,
                    budgetAmount:
                        input.budgetAmount !== undefined
                            ? Number(input.budgetAmount || 0)
                            : existing.budgetAmount,
                    currency: input.currency !== undefined ? input.currency : existing.currency,
                    clientId: input.clientId !== undefined ? input.clientId : existing.clientId,
                    clientName:
                        input.clientName !== undefined
                            ? input.clientName.trim()
                            : existing.clientName,
                    vendorName:
                        input.vendorName !== undefined
                            ? input.vendorName.trim()
                            : existing.vendorName,
                    vendorContact:
                        input.vendorContact !== undefined
                            ? input.vendorContact.trim()
                            : existing.vendorContact,
                    externalLinks:
                        input.externalLinks !== undefined
                            ? input.externalLinks
                            : existing.externalLinks,
                    customSpecs:
                        input.customSpecs !== undefined
                            ? input.customSpecs
                            : existing.customSpecs,
                    progressOverride:
                        input.progressOverride !== undefined
                            ? input.progressOverride
                            : existing.progressOverride,
                    isPinned: input.isPinned !== undefined ? input.isPinned : existing.isPinned,
                    updatedAt: new Date(),
                };
                setDemoProjects((prev) => prev.map((p) => (p.id === id ? updatedResult : p)));
                showToast('อัปเดตโปรเจกต์แล้ว (โหมดทดลอง)', 'success');
                return updatedResult;
            }

            try {
                const updatePayload: Record<string, unknown> = {
                    updated_by: currentUserId || null,
                };
                if (input.name !== undefined) updatePayload.name = input.name.trim();
                if (input.code !== undefined) updatePayload.code = input.code.trim().toUpperCase() || null;
                if (input.description !== undefined) updatePayload.description = input.description.trim() || null;
                if (input.category !== undefined) updatePayload.category = input.category;
                if (input.status !== undefined) updatePayload.status = input.status;
                if (input.priority !== undefined) updatePayload.priority = input.priority;
                if (input.healthStatus !== undefined) updatePayload.health_status = input.healthStatus;
                if (input.color !== undefined) updatePayload.color = input.color;
                if (input.thumbnailUrl !== undefined) {
                    updatePayload.thumbnail_url = input.thumbnailUrl?.trim() || null;
                }
                if (input.ownerId !== undefined) updatePayload.owner_id = input.ownerId || null;
                if (input.startDate !== undefined) updatePayload.start_date = formatDateOnly(input.startDate);
                if (input.targetLaunchDate !== undefined) {
                    updatePayload.target_launch_date = formatDateOnly(input.targetLaunchDate);
                }
                if (input.budgetAmount !== undefined) {
                    updatePayload.budget_amount = Number(input.budgetAmount || 0);
                }
                if (input.currency !== undefined) updatePayload.currency = input.currency;
                if (input.clientId !== undefined) updatePayload.client_id = input.clientId || null;
                if (input.clientName !== undefined) updatePayload.client_name = input.clientName.trim();
                if (input.vendorName !== undefined) updatePayload.vendor_name = input.vendorName.trim();
                if (input.vendorContact !== undefined) {
                    updatePayload.vendor_contact = input.vendorContact.trim();
                }
                if (input.externalLinks !== undefined) updatePayload.external_links = input.externalLinks;
                if (input.customSpecs !== undefined) updatePayload.custom_specs = input.customSpecs;
                if (input.progressOverride !== undefined) {
                    updatePayload.progress_override = input.progressOverride;
                }
                if (input.isPinned !== undefined) updatePayload.is_pinned = input.isPinned;

                let { data, error: updateError } = await supabase
                    .from('projects')
                    .update(updatePayload)
                    .eq('id', id)
                    .eq('org_id', activeOrgId)
                    .select('*')
                    .single();

                if (updateError && isMissingEnterpriseColumnError(updateError)) {
                    const isSpecsOnlyUpdate =
                        Object.keys(updatePayload).every(
                            (k) => k === 'custom_specs' || k === 'updated_by'
                        ) && 'custom_specs' in updatePayload;
                    if (updateError.message?.includes('custom_specs') && isSpecsOnlyUpdate) {
                        showToast(
                            'กรุณารัน SQL Migration เพิ่มคอลัมน์ custom_specs บน Supabase ก่อนบันทึกข้อมูลจำเพาะ',
                            'error'
                        );
                        return null;
                    }
                    if (updateError.message?.includes('custom_specs') && 'custom_specs' in updatePayload) {
                        const { custom_specs: _omittedSpecs, ...withoutSpecs } = updatePayload;
                        const specRetry = await supabase
                            .from('projects')
                            .update(withoutSpecs)
                            .eq('id', id)
                            .eq('org_id', activeOrgId)
                            .select('*')
                            .single();
                        data = specRetry.data;
                        updateError = specRetry.error;
                    }
                    if (updateError && isMissingEnterpriseColumnError(updateError)) {
                        const legacyPayload = stripEnterpriseFields(updatePayload);
                        if (updateError.message?.includes('thumbnail_url')) {
                            delete legacyPayload.thumbnail_url;
                        }
                        const retry = await supabase
                            .from('projects')
                            .update(legacyPayload)
                            .eq('id', id)
                            .eq('org_id', activeOrgId)
                            .select('*')
                            .single();
                        data = retry.data;
                        updateError = retry.error;
                    }
                }

                if (updateError) throw updateError;

                const updated = mapRowToProject(data as ProjectRow);
                setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
                setHydratedById((prev) => (prev[id] ? { ...prev, [id]: updated } : prev));
                setPinnedProjects((prev) => {
                    const filtered = prev.filter((p) => p.id !== id);
                    if (updated.isPinned && updated.status !== 'ARCHIVED') {
                        return [updated, ...filtered];
                    }
                    return filtered;
                });

                showToast(`อัปเดตโปรเจกต์ "${updated.name}" แล้ว`, 'success');
                return updated;
            } catch (err) {
                const msg =
                    err && typeof err === 'object' && 'code' in err && err.code === '23505'
                        ? 'รหัสโปรเจกต์ (Code) นี้ซ้ำกับโปรเจกต์อื่น'
                        : err instanceof Error
                          ? err.message
                          : 'อัปเดตโปรเจกต์ไม่สำเร็จ';
                showToast(msg, 'error');
                return null;
            }
        },
        [activeOrgId, currentUserId, isDemoMode, showToast]
    );

    const uploadProjectThumbnail = useCallback(
        async (file: File, projectId?: string): Promise<string | null> => {
            const isHeic = file.name.toLowerCase().endsWith('.heic');
            if (!file.type.startsWith('image/') && !isHeic) {
                showToast('กรุณาเลือกไฟล์รูปภาพเท่านั้น (JPG, PNG, WEBP)', 'error');
                return null;
            }
            if (file.size > 12 * 1024 * 1024) {
                showToast('ขนาดไฟล์รูปภาพต้องไม่เกิน 12 MB', 'error');
                return null;
            }

            try {
                const compressed = await compressImage(file, 640, 0.85);

                if (isDemoMode) {
                    const dataUrl = await new Promise<string>((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onload = () => resolve(String(reader.result || ''));
                        reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
                        reader.readAsDataURL(compressed);
                    });
                    return dataUrl || null;
                }

                const cleanPrefix = projectId ? `project-${projectId}` : 'project-new';
                const storagePath = getOrgStoragePath(
                    `projects/${cleanPrefix}-${Date.now()}.jpg`,
                    activeOrgId
                );

                const { error: uploadError } = await supabase.storage
                    .from('avatars')
                    .upload(storagePath, compressed, {
                        contentType: compressed.type || 'image/jpeg',
                        upsert: true,
                    });

                if (uploadError) throw uploadError;

                const { data: urlData } = supabase.storage
                    .from('avatars')
                    .getPublicUrl(storagePath);

                return urlData.publicUrl || null;
            } catch (err) {
                const msg =
                    err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปโปรเจกต์ได้';
                showToast(msg, 'error');
                return null;
            }
        },
        [activeOrgId, isDemoMode, showToast]
    );

    const updateProjectThumbnail = useCallback(
        async (projectId: string, file: File): Promise<string | null> => {
            const uploadedUrl = await uploadProjectThumbnail(file, projectId);
            if (!uploadedUrl) return null;
            const updated = await updateProject(projectId, { thumbnailUrl: uploadedUrl });
            return updated?.thumbnailUrl || null;
        },
        [updateProject, uploadProjectThumbnail]
    );

    const togglePinProject = useCallback(
        async (project: Project): Promise<boolean> => {
            const nextPinned = !project.isPinned;

            if (isDemoMode) {
                setDemoProjects((prev) =>
                    prev.map((p) => (p.id === project.id ? { ...p, isPinned: nextPinned } : p))
                );
                return true;
            }

            // Optimistic update
            setProjects((prev) =>
                prev.map((p) => (p.id === project.id ? { ...p, isPinned: nextPinned } : p))
            );
            setPinnedProjects((prev) => {
                const without = prev.filter((p) => p.id !== project.id);
                return nextPinned ? [{ ...project, isPinned: true }, ...without] : without;
            });

            try {
                const { error: pinError } = await supabase
                    .from('projects')
                    .update({ is_pinned: nextPinned, updated_by: currentUserId || null })
                    .eq('id', project.id)
                    .eq('org_id', activeOrgId);

                if (pinError) throw pinError;
                return true;
            } catch (err) {
                // Rollback
                await refresh();
                const msg = err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนสถานะปักหมุดได้';
                showToast(msg, 'error');
                return false;
            }
        },
        [activeOrgId, currentUserId, isDemoMode, refresh, showToast]
    );

    const archiveProject = useCallback(
        async (project: Project): Promise<boolean> => {
            const nextStatus: ProjectStatus = project.status === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED';
            const updated = await updateProject(project.id, {
                status: nextStatus,
                isPinned: nextStatus === 'ARCHIVED' ? false : project.isPinned,
            });
            if (updated && !includeArchived && nextStatus === 'ARCHIVED' && !isDemoMode) {
                setProjects((prev) => prev.filter((p) => p.id !== project.id));
                setTotalCount((c) => Math.max(0, c - 1));
            }
            return Boolean(updated);
        },
        [includeArchived, isDemoMode, updateProject]
    );

    const softDeleteProject = useCallback(
        async (project: Project): Promise<boolean> => {
            if (isDemoMode) {
                setDemoProjects((prev) => prev.filter((p) => p.id !== project.id));
                showToast(`ลบโปรเจกต์ "${project.name}" แล้ว (โหมดทดลอง)`, 'info');
                return true;
            }

            try {
                const { error: deleteError } = await supabase
                    .from('projects')
                    .update({
                        deleted_at: new Date().toISOString(),
                        is_pinned: false,
                        updated_by: currentUserId || null,
                    })
                    .eq('id', project.id)
                    .eq('org_id', activeOrgId);

                if (deleteError) throw deleteError;

                setProjects((prev) => prev.filter((p) => p.id !== project.id));
                setPinnedProjects((prev) => prev.filter((p) => p.id !== project.id));
                setTotalCount((c) => Math.max(0, c - 1));
                showToast(`ลบโปรเจกต์ "${project.name}" เรียบร้อยแล้ว`, 'info');
                return true;
            } catch (err) {
                const msg = err instanceof Error ? err.message : 'ลบโปรเจกต์ไม่สำเร็จ';
                showToast(msg, 'error');
                return false;
            }
        },
        [activeOrgId, currentUserId, isDemoMode, showToast]
    );

    return {
        projects: effectiveProjects,
        pinnedProjects: effectivePinned,
        projectById,
        totalCount: effectiveTotalCount,
        hasMore,
        isLoading,
        isLoadingMore,
        error,
        isMissingTable,
        loadMore,
        refresh,
        ensureProjectsLoaded,
        createProject,
        updateProject,
        uploadProjectThumbnail,
        updateProjectThumbnail,
        togglePinProject,
        archiveProject,
        softDeleteProject,
    };
};
