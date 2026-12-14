import React, { useState, useEffect, useMemo } from 'react';
import { FolderKanban, Layers, Compass } from 'lucide-react';
import { ProjectWorkstream } from '../../../types';
import { Project, ProjectPhase } from '../../../types/project';
import { supabase } from '../../../lib/supabase';
import { getActiveOrgIdSync } from '../../../lib/tenantStorage';
import { useDemoSandbox } from '../../../context/DemoSandboxContext';
import { createDemoProjects, createDemoProjectPhases } from '../../../mocks/demoProjects';
import { getProjectColorPreset } from '../../../constants/projectConstants';
import { useProjectCatalog } from '../../../hooks/useProjectCatalog';
import FilterDropdown, { type FilterOption } from '../../common/FilterDropdown';

interface CFProjectLinkerProps {
    projectId: string;
    setProjectId: (id: string) => void;
    phaseId: string;
    setPhaseId: (id: string) => void;
    workstream: ProjectWorkstream;
    setWorkstream: (ws: ProjectWorkstream) => void;
}

interface LightweightProjectRow {
    id: string;
    name: string;
    code?: string | null;
    color?: string | null;
    status?: string | null;
    is_pinned?: boolean | null;
}

interface LightweightPhaseRow {
    id: string;
    project_id: string;
    name: string;
    sort_order?: number | null;
}

export const CFProjectLinker: React.FC<CFProjectLinkerProps> = ({
    projectId,
    setProjectId,
    phaseId,
    setPhaseId,
    workstream,
    setWorkstream,
}) => {
    const { isDemoMode } = useDemoSandbox();
    const { workstreams } = useProjectCatalog();
    const [projects, setProjects] = useState<Pick<Project, 'id' | 'name' | 'code' | 'color' | 'status' | 'isPinned'>[]>([]);
    const [phases, setPhases] = useState<Pick<ProjectPhase, 'id' | 'projectId' | 'name' | 'sortOrder'>[]>([]);

    useEffect(() => {
        let cancelled = false;
        const loadProjects = async () => {
            if (isDemoMode) {
                setProjects(createDemoProjects());
                return;
            }
            const orgId = getActiveOrgIdSync();
            if (!orgId) return;
            const { data, error } = await supabase
                .from('projects')
                .select('id, name, code, color, status, is_pinned')
                .eq('org_id', orgId)
                .neq('status', 'ARCHIVED')
                .order('is_pinned', { ascending: false })
                .order('updated_at', { ascending: false })
                .limit(100);
            if (!cancelled && !error && Array.isArray(data)) {
                setProjects(
                    (data as LightweightProjectRow[]).map((r) => ({
                        id: r.id,
                        name: r.name,
                        code: r.code || '',
                        color: r.color || '#A78BFA',
                        status: (r.status as Project['status']) || 'ACTIVE',
                        isPinned: Boolean(r.is_pinned),
                    }))
                );
            }
        };
        loadProjects();
        return () => {
            cancelled = true;
        };
    }, [isDemoMode]);

    useEffect(() => {
        let cancelled = false;
        if (!projectId) {
            setPhases([]);
            return;
        }
        const loadPhases = async () => {
            if (isDemoMode) {
                setPhases(createDemoProjectPhases().filter((p) => p.projectId === projectId));
                return;
            }
            const orgId = getActiveOrgIdSync();
            if (!orgId) return;
            const { data, error } = await supabase
                .from('project_phases')
                .select('id, project_id, name, sort_order')
                .eq('org_id', orgId)
                .eq('project_id', projectId)
                .is('deleted_at', null)
                .order('sort_order', { ascending: true });
            if (!cancelled && !error && Array.isArray(data)) {
                setPhases(
                    (data as LightweightPhaseRow[]).map((r) => ({
                        id: r.id,
                        projectId: r.project_id,
                        name: r.name,
                        sortOrder: r.sort_order ?? 0,
                    }))
                );
            }
        };
        loadPhases();
        return () => {
            cancelled = true;
        };
    }, [isDemoMode, projectId]);

    const projectOptions = useMemo<FilterOption[]>(
        () =>
            projects.map((p) => {
                const preset = getProjectColorPreset(p.color);
                return {
                    key: p.id,
                    label: p.name,
                    subLabel: p.code || undefined,
                    icon: <span className={`w-2.5 h-2.5 rounded-full ${preset.swatchBg}`} />,
                };
            }),
        [projects]
    );

    const phaseOptions = useMemo<FilterOption[]>(
        () => phases.map((p) => ({ key: p.id, label: p.name })),
        [phases]
    );

    const workstreamOptions = useMemo<FilterOption[]>(
        () =>
            workstreams.map((ws) => ({
                key: ws.key,
                label: ws.label,
                icon: <span className={`w-2.5 h-2.5 rounded-full ${ws.dotClass}`} />,
            })),
        [workstreams]
    );

    if (projects.length === 0 && !projectId) {
        return null;
    }

    return (
        <div className="bg-violet-50/35 border border-violet-200/70 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-800 font-semibold text-xs sm:text-sm">
                    <FolderKanban className="w-4 h-4 text-violet-500 shrink-0" />
                    <span>เชื่อมเข้าโปรเจกต์ (Project Calendar)</span>
                </div>
                <span className="text-[11px] text-slate-400 font-medium">
                    แสดงร่วมบนไทม์ไลน์โปรเจกต์
                </span>
            </div>

            <div className={`grid grid-cols-1 ${projectId ? 'sm:grid-cols-3' : ''} gap-2.5`}>
                <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-600">
                        โปรเจกต์ (ไม่บังคับ)
                    </label>
                    <FilterDropdown
                        label="ไม่ผูกกับโปรเจกต์"
                        value={projectId}
                        onChange={(val) => {
                            const nextId = val === 'ALL' ? '' : val;
                            setProjectId(nextId);
                            if (nextId !== projectId) setPhaseId('');
                        }}
                        options={projectOptions}
                        showAllOption={false}
                        clearable
                        searchable={projects.length > 5}
                        usePortal
                        portalZIndexClass="z-[75]"
                        size="sm"
                        accent="pastel"
                        panelWidthClass="w-72"
                        buttonClassName="w-full min-h-[38px]"
                    />
                </div>

                {projectId && (
                    <>
                        <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-slate-600">
                                เฟสงาน (Phase)
                            </label>
                            <FilterDropdown
                                label="ไม่ระบุเฟส"
                                value={phaseId}
                                onChange={(val) => setPhaseId(val === 'ALL' ? '' : val)}
                                options={phaseOptions}
                                icon={<Layers className="w-3.5 h-3.5" />}
                                showAllOption={false}
                                clearable
                                searchable={false}
                                usePortal
                                portalZIndexClass="z-[75]"
                                size="sm"
                                accent="pastel"
                                panelWidthClass="w-64"
                                buttonClassName="w-full min-h-[38px]"
                            />
                        </div>

                        <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-slate-600">
                                สายงาน (Workstream)
                            </label>
                            <FilterDropdown
                                label="สายงาน"
                                value={workstream}
                                onChange={(val) => {
                                    if (val && val !== 'ALL') {
                                        setWorkstream(val as ProjectWorkstream);
                                    }
                                }}
                                options={workstreamOptions}
                                icon={<Compass className="w-3.5 h-3.5" />}
                                showAllOption={false}
                                clearable={false}
                                searchable={workstreams.length > 6}
                                usePortal
                                portalZIndexClass="z-[75]"
                                size="sm"
                                accent="pastel"
                                panelWidthClass="w-64"
                                buttonClassName="w-full min-h-[38px]"
                            />
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default CFProjectLinker;
