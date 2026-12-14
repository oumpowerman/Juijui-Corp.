import { useCallback, useEffect, useMemo, useState } from 'react';
import { MasterOption, ProjectWorkstream } from '../types';
import {
    getFallbackWorkstreamMeta,
    getWorkstreamColorToken,
    PROJECT_CHECKLIST_PRESETS,
    PROJECT_WORKSTREAM_LIST,
    ProjectChecklistPreset,
    ProjectWorkstreamMeta,
} from '../constants/projectConstants';
import { useMasterData } from './useMasterData';
import { useDemoSandbox } from '../context/DemoSandboxContext';
import { useToast } from '../context/ToastContext';

export const MASTER_TYPE_PROJECT_WORKSTREAM = 'PROJECT_WORKSTREAM';
export const MASTER_TYPE_PROJECT_CHECKLIST_PRESET = 'PROJECT_CHECKLIST_PRESET';

// In-memory reactive store strictly for 10-Minute Sandbox Demo Mode (never touches Supabase)
let demoCustomOptions: MasterOption[] = [];
const demoListeners = new Set<() => void>();

const notifyDemoCatalog = () => {
    demoListeners.forEach((listener) => listener());
};

const addDemoOption = (option: Omit<MasterOption, 'id'>): MasterOption => {
    const created: MasterOption = {
        ...option,
        id: `demo-opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    demoCustomOptions = [...demoCustomOptions, created];
    notifyDemoCatalog();
    return created;
};

const updateDemoOption = (option: MasterOption): void => {
    demoCustomOptions = demoCustomOptions.map((o) => (o.id === option.id ? option : o));
    notifyDemoCatalog();
};

const deleteDemoOption = (id: string): void => {
    demoCustomOptions = demoCustomOptions.filter((o) => o.id !== id);
    notifyDemoCatalog();
};

export const slugifyWorkstreamKey = (raw: string): string => {
    const cleaned = raw
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40);
    return cleaned || `WS_${Date.now().toString(36).toUpperCase()}`;
};

export const parseChecklistPresetItems = (raw?: string | null): string[] => {
    if (!raw) return [];
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
            return parsed
                .filter((item): item is string => typeof item === 'string')
                .map((item) => item.trim())
                .filter(Boolean);
        }
    } catch {
        // Fallback: newline-separated text
    }
    return trimmed
        .split('\n')
        .map((line) => line.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean);
};

export const serializeChecklistPresetItems = (items: readonly string[]): string =>
    JSON.stringify(
        items
            .map((item) => item.trim())
            .filter(Boolean)
    );

export interface SaveWorkstreamInput {
    id?: string;
    key: string;
    label: string;
    shortLabel: string;
    colorKey: string;
    isActive?: boolean;
    sortOrder?: number;
}

export interface SaveChecklistPresetInput {
    id?: string;
    label: string;
    workstream: ProjectWorkstream;
    items: readonly string[];
    isActive?: boolean;
}

export const useProjectCatalog = () => {
    const {
        masterOptions,
        addMasterOption,
        updateMasterOption,
        deleteMasterOption,
    } = useMasterData();
    const { isDemoMode } = useDemoSandbox();
    const { showToast } = useToast();

    const [demoTick, setDemoTick] = useState(0);

    useEffect(() => {
        if (!isDemoMode) return;
        const listener = () => setDemoTick((t) => t + 1);
        demoListeners.add(listener);
        return () => {
            demoListeners.delete(listener);
        };
    }, [isDemoMode]);

    const effectiveOptions = useMemo(() => {
        if (isDemoMode) {
            void demoTick;
            return [...masterOptions, ...demoCustomOptions];
        }
        return masterOptions;
    }, [demoTick, isDemoMode, masterOptions]);

    const workstreamOptions = useMemo(
        () =>
            effectiveOptions
                .filter((opt) => opt.type === MASTER_TYPE_PROJECT_WORKSTREAM)
                .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
        [effectiveOptions]
    );

    const checklistPresetOptions = useMemo(
        () =>
            effectiveOptions
                .filter((opt) => opt.type === MASTER_TYPE_PROJECT_CHECKLIST_PRESET)
                .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
        [effectiveOptions]
    );

    const { allWorkstreams, activeWorkstreams, workstreamMap } = useMemo(() => {
        const overrideByKey = new Map<string, MasterOption>();
        workstreamOptions.forEach((opt) => {
            if (opt.key) overrideByKey.set(opt.key.trim().toUpperCase(), opt);
        });

        const merged: ProjectWorkstreamMeta[] = [];
        const seenKeys = new Set<string>();

        // 1. Custom org-defined workstreams (ordered first if user set low sortOrder, or appended)
        // First map built-ins with any Master Data overrides
        PROJECT_WORKSTREAM_LIST.forEach((builtIn) => {
            const keyUpper = builtIn.key.toUpperCase();
            seenKeys.add(keyUpper);
            const override = overrideByKey.get(keyUpper);
            if (override) {
                const token = getWorkstreamColorToken(override.color || builtIn.colorKey);
                merged.push({
                    key: builtIn.key,
                    label: override.label?.trim() || builtIn.label,
                    shortLabel: override.description?.trim() || builtIn.shortLabel,
                    colorKey: token.key,
                    dotClass: token.dotClass,
                    textClass: token.textClass,
                    isBuiltIn: true,
                    isCustom: false,
                    masterOptionId: override.id,
                    isActive: override.isActive !== false,
                });
            } else {
                merged.push({
                    ...builtIn,
                    isActive: true,
                });
            }
        });

        // 2. Pure custom workstreams created by the organization
        workstreamOptions.forEach((opt) => {
            const keyUpper = opt.key.trim().toUpperCase();
            if (!keyUpper || seenKeys.has(keyUpper)) return;
            seenKeys.add(keyUpper);
            const token = getWorkstreamColorToken(opt.color);
            merged.push({
                key: keyUpper,
                label: opt.label?.trim() || keyUpper,
                shortLabel: opt.description?.trim() || opt.label?.trim().slice(0, 14) || keyUpper,
                colorKey: token.key,
                dotClass: token.dotClass,
                textClass: token.textClass,
                isBuiltIn: false,
                isCustom: true,
                masterOptionId: opt.id,
                isActive: opt.isActive !== false,
            });
        });

        const active = merged.filter((ws) => ws.isActive !== false);
        const map = new Map<string, ProjectWorkstreamMeta>();
        merged.forEach((ws) => {
            map.set(ws.key, ws);
            map.set(ws.key.toUpperCase(), ws);
        });

        return {
            allWorkstreams: merged,
            activeWorkstreams: active.length > 0 ? active : [...PROJECT_WORKSTREAM_LIST],
            workstreamMap: map,
        };
    }, [workstreamOptions]);

    const resolveWorkstreamMeta = useCallback(
        (key?: string | null): ProjectWorkstreamMeta => {
            const clean = (key || 'GENERAL').trim();
            return (
                workstreamMap.get(clean) ||
                workstreamMap.get(clean.toUpperCase()) ||
                getFallbackWorkstreamMeta(clean)
            );
        },
        [workstreamMap]
    );

    const checklistPresets = useMemo<ProjectChecklistPreset[]>(() => {
        const customPresets: ProjectChecklistPreset[] = checklistPresetOptions
            .filter((opt) => opt.isActive !== false)
            .map((opt) => ({
                id: `custom-preset-${opt.id}`,
                masterOptionId: opt.id,
                label: opt.label,
                workstream: (opt.parentKey?.trim() || 'GENERAL') as ProjectWorkstream,
                items: parseChecklistPresetItems(opt.description),
                isCustom: true,
            }))
            .filter((preset) => preset.items.length > 0);

        return [...customPresets, ...PROJECT_CHECKLIST_PRESETS];
    }, [checklistPresetOptions]);

    const saveWorkstream = useCallback(
        async (input: SaveWorkstreamInput): Promise<boolean> => {
            const cleanLabel = input.label.trim();
            if (!cleanLabel) return false;
            const cleanKey = slugifyWorkstreamKey(input.key || cleanLabel);
            const cleanShort = input.shortLabel.trim() || cleanLabel.slice(0, 14);
            const token = getWorkstreamColorToken(input.colorKey);
            const existingOpt = input.id
                ? workstreamOptions.find((o) => o.id === input.id)
                : workstreamOptions.find((o) => o.key.toUpperCase() === cleanKey);

            if (isDemoMode) {
                if (existingOpt && existingOpt.id.startsWith('demo-opt-')) {
                    updateDemoOption({
                        ...existingOpt,
                        key: cleanKey,
                        label: cleanLabel,
                        description: cleanShort,
                        color: token.key,
                        isActive: input.isActive !== false,
                    });
                } else {
                    addDemoOption({
                        type: MASTER_TYPE_PROJECT_WORKSTREAM,
                        key: cleanKey,
                        label: cleanLabel,
                        description: cleanShort,
                        color: token.key,
                        sortOrder: input.sortOrder ?? workstreamOptions.length + 1,
                        isActive: input.isActive !== false,
                    });
                }
                showToast(`บันทึกสายงาน "${cleanLabel}" แล้ว (โหมดทดลอง)`, 'success');
                return true;
            }

            if (existingOpt) {
                return updateMasterOption({
                    ...existingOpt,
                    key: cleanKey,
                    label: cleanLabel,
                    description: cleanShort,
                    color: token.key,
                    isActive: input.isActive !== false,
                });
            }

            return addMasterOption({
                type: MASTER_TYPE_PROJECT_WORKSTREAM,
                key: cleanKey,
                label: cleanLabel,
                description: cleanShort,
                color: token.key,
                sortOrder: input.sortOrder ?? workstreamOptions.length + 1,
                isActive: input.isActive !== false,
            });
        },
        [addMasterOption, isDemoMode, showToast, updateMasterOption, workstreamOptions]
    );

    const toggleWorkstreamActive = useCallback(
        async (ws: ProjectWorkstreamMeta): Promise<boolean> => {
            const nextActive = ws.isActive === false;
            return saveWorkstream({
                id: ws.masterOptionId,
                key: ws.key,
                label: ws.label,
                shortLabel: ws.shortLabel,
                colorKey: ws.colorKey || 'slate',
                isActive: nextActive,
            });
        },
        [saveWorkstream]
    );

    const removeCustomWorkstream = useCallback(
        async (masterOptionId: string): Promise<boolean> => {
            if (isDemoMode) {
                deleteDemoOption(masterOptionId);
                showToast('ลบสายงานแล้ว (โหมดทดลอง)', 'info');
                return true;
            }
            return deleteMasterOption(masterOptionId);
        },
        [deleteMasterOption, isDemoMode, showToast]
    );

    const saveChecklistPreset = useCallback(
        async (input: SaveChecklistPresetInput): Promise<boolean> => {
            const cleanLabel = input.label.trim();
            const cleanItems = input.items.map((item) => item.trim()).filter(Boolean);
            if (!cleanLabel || cleanItems.length === 0) return false;

            const existingOpt = input.id
                ? checklistPresetOptions.find((o) => o.id === input.id)
                : undefined;

            const serialized = serializeChecklistPresetItems(cleanItems);
            const wsKey = (input.workstream || 'GENERAL').trim() || 'GENERAL';
            const token = resolveWorkstreamMeta(wsKey);

            if (isDemoMode) {
                if (existingOpt && existingOpt.id.startsWith('demo-opt-')) {
                    updateDemoOption({
                        ...existingOpt,
                        label: cleanLabel,
                        parentKey: wsKey,
                        description: serialized,
                        color: token.colorKey || 'violet',
                        isActive: input.isActive !== false,
                    });
                } else {
                    addDemoOption({
                        type: MASTER_TYPE_PROJECT_CHECKLIST_PRESET,
                        key: `CHK_${Date.now().toString(36).toUpperCase()}`,
                        label: cleanLabel,
                        parentKey: wsKey,
                        description: serialized,
                        color: token.colorKey || 'violet',
                        sortOrder: checklistPresetOptions.length + 1,
                        isActive: input.isActive !== false,
                    });
                }
                showToast(`บันทึกชุดเช็กลิสต์ "${cleanLabel}" แล้ว (โหมดทดลอง)`, 'success');
                return true;
            }

            if (existingOpt) {
                return updateMasterOption({
                    ...existingOpt,
                    label: cleanLabel,
                    parentKey: wsKey,
                    description: serialized,
                    color: token.colorKey || 'violet',
                    isActive: input.isActive !== false,
                });
            }

            return addMasterOption({
                type: MASTER_TYPE_PROJECT_CHECKLIST_PRESET,
                key: `CHK_${Date.now().toString(36).toUpperCase()}`,
                label: cleanLabel,
                parentKey: wsKey,
                description: serialized,
                color: token.colorKey || 'violet',
                sortOrder: checklistPresetOptions.length + 1,
                isActive: input.isActive !== false,
            });
        },
        [
            addMasterOption,
            checklistPresetOptions,
            isDemoMode,
            resolveWorkstreamMeta,
            showToast,
            updateMasterOption,
        ]
    );

    const removeChecklistPreset = useCallback(
        async (masterOptionId: string): Promise<boolean> => {
            if (isDemoMode) {
                deleteDemoOption(masterOptionId);
                showToast('ลบชุดเช็กลิสต์แล้ว (โหมดทดลอง)', 'info');
                return true;
            }
            return deleteMasterOption(masterOptionId);
        },
        [deleteMasterOption, isDemoMode, showToast]
    );

    return {
        workstreams: activeWorkstreams,
        allWorkstreams,
        checklistPresets,
        customChecklistOptions: checklistPresetOptions,
        resolveWorkstreamMeta,
        saveWorkstream,
        toggleWorkstreamActive,
        removeCustomWorkstream,
        saveChecklistPreset,
        removeChecklistPreset,
    };
};
