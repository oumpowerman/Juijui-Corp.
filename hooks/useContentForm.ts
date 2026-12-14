import React, { useState, useEffect, useMemo } from 'react';
import { format, isValid } from 'date-fns';
import { Task, Status, Priority, ContentPillar, ContentFormat, Platform, TaskAsset, Channel, MasterOption, TaskPerformance, Difficulty, AssigneeType, Script, User, ProjectWorkstream } from '../types';
import { useStorage } from '../context/StorageContext';

interface UseContentFormProps {
    initialData?: Task | null;
    selectedDate?: Date | null;
    sourceScript?: Script | null; // NEW: Source script for promote flow
    channels: Channel[];
    masterOptions: MasterOption[];
    currentUser?: User;
    onSave: (task: Task) => void;
    tagInputRef?: React.RefObject<any>;
}

export const useContentForm = ({ initialData, selectedDate, sourceScript, channels, masterOptions, onSave, currentUser, tagInputRef }: UseContentFormProps) => {
    const { storageConfigs } = useStorage();

    // --- State ---
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [remark, setRemark] = useState('');
    
    // Dates & Status
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [isStock, setIsStock] = useState(false);
    const [scheduledTime, setScheduledTime] = useState(''); 
    const [status, setStatus] = useState<string>(''); 
    const [tags, setTags] = useState<string[]>([]);
    
    // Content Specifics
    const [channelId, setChannelId] = useState<string>('');
    const [targetPlatforms, setTargetPlatforms] = useState<Platform[]>(['YOUTUBE', 'FACEBOOK', 'TIKTOK', 'INSTAGRAM']);
    const [pillar, setPillar] = useState<string>('');
    const [contentFormats, setContentFormats] = useState<string[]>([]); // New Multi
    const [category, setCategory] = useState('');
    const [publishedLinks, setPublishedLinks] = useState<Record<string, string>>({}); 

    // Production Info
    const [shootDate, setShootDate] = useState('');
    const [shootLocation, setShootLocation] = useState('');
    const [localPath, setLocalPath] = useState('');
    const [driveLabel, setDriveLabel] = useState('');
    const [storageHubId, setStorageHubId] = useState('');

    // People
    const [ideaOwnerIds, setIdeaOwnerIds] = useState<string[]>([]);
    const [editorIds, setEditorIds] = useState<string[]>([]);
    const [assigneeIds, setAssigneeIds] = useState<string[]>([]); // Support/Sub
    
    // Other
    const [assets, setAssets] = useState<TaskAsset[]>([]);
    const [subChecklistProgress, setSubChecklistProgress] = useState<Record<string, boolean>>({});
        
    // Script & Project Integration
    const [scriptId, setScriptId] = useState<string | undefined>(undefined);
    const [projectId, setProjectId] = useState<string>('');
    const [phaseId, setPhaseId] = useState<string>('');
    const [workstream, setWorkstream] = useState<ProjectWorkstream>('CONTENT_ADS');
    
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false); // NEW: Track saving state

    // --- Options from Master Data ---
    const formatOptions = useMemo(() => 
        masterOptions.filter(o => o.type === 'FORMAT' && o.isActive).sort((a,b) => a.sortOrder - b.sortOrder),
    [masterOptions]);

    const pillarOptions = useMemo(() => {
        const base = masterOptions.filter(o => o.type === 'PILLAR' && o.isActive);
        const filtered = !channelId
            ? base
            : base.filter(o => o.parentKey === channelId);
        
        // Append current selected pillar if missing from list (e.g. legacy/deactivated option)
        const currentPillarOption = pillar ? masterOptions.find(o => o.key === pillar) : null;
        if (currentPillarOption && !filtered.some(o => o.key === pillar)) {
            const suffix = !currentPillarOption.isActive ? ' (ปิดการใช้งาน)' : ' (นอกแกนปัจจุบัน)';
            filtered.push({
                ...currentPillarOption,
                label: `${currentPillarOption.label}${suffix}`
            });
        }

        return filtered.map(o => {
            if (o.parentKey) {
                const channel = channels.find(c => c.id === o.parentKey);
                if (channel) {
                    const cleanedLabel = o.label.includes('(') ? o.label : `${o.label} (${channel.name})`;
                    return {
                        ...o,
                        label: cleanedLabel
                    };
                }
            }
            return o;
        }).sort((a,b) => a.sortOrder - b.sortOrder);
    }, [masterOptions, channelId, channels, pillar]);

    const categoryOptions = useMemo(() => {
        const base = masterOptions.filter(o => o.type === 'CATEGORY' && o.isActive);
        const filtered = !pillar
            ? []
            : base.filter(o => o.parentKey === pillar);

        // Append current selected category if missing from list
        const currentCatOption = category ? masterOptions.find(o => o.key === category) : null;
        if (currentCatOption && !filtered.some(o => o.key === category)) {
            const suffix = !currentCatOption.isActive ? ' (ปิดการใช้งาน)' : ' (นอกหมวดหมู่ปัจจุบัน)';
            filtered.push({
                ...currentCatOption,
                label: `${currentCatOption.label}${suffix}`
            });
        }

        return filtered.map(o => {
            if (o.parentKey) {
                const parentPillar = masterOptions.find(p => p.type === 'PILLAR' && p.key === o.parentKey);
                if (parentPillar) {
                    const cleanedLabel = o.label.includes('(') ? o.label : `${o.label} (${parentPillar.label})`;
                    return {
                        ...o,
                        label: cleanedLabel
                    };
                }
            }
            return o;
        }).sort((a,b) => a.sortOrder - b.sortOrder);
    }, [masterOptions, pillar, category]);

    const statusOptions = useMemo(() => 
        masterOptions.filter(o => o.type === 'STATUS' && o.isActive).sort((a,b) => a.sortOrder - b.sortOrder),
    [masterOptions]);

    // Safety sync: If channelId changes, reset selected pillar/category if they are not allowed on the new channel
    // However, if the pillar or category is the initial saved value of this content task, AND the channel hasn't changed, we keep it!
    useEffect(() => {
        if (channelId) {
            const hasChannelChanged = initialData && initialData.type === 'CONTENT' && initialData.channelId !== channelId;

            if (pillar) {
                const isOriginalPillar = initialData && initialData.type === 'CONTENT' && initialData.pillar === pillar;
                const keepPillar = isOriginalPillar && !hasChannelChanged;

                if (!keepPillar) {
                    const validPillars = masterOptions.filter(o => o.type === 'PILLAR' && o.isActive && (!o.parentKey || o.parentKey === channelId));
                    if (!validPillars.some(o => o.key === pillar)) {
                        setPillar('');
                    }
                }
            }
        }
    }, [channelId, masterOptions, initialData]);

    // ✅ Auto-clear Category when Pillar changes or if Category is not valid for selected Pillar
    useEffect(() => {
        if (pillar) {
            if (category) {
                const isOriginalCat = initialData && initialData.type === 'CONTENT' && initialData.category === category;
                const isOriginalPillar = initialData && initialData.type === 'CONTENT' && initialData.pillar === pillar;
                // If this is the initial pillar & category loaded from DB, we do not clear it
                if (isOriginalCat && isOriginalPillar) {
                    return;
                }

                // Otherwise check if category belongs to the current selected pillar
                const validCats = masterOptions.filter(o => o.type === 'CATEGORY' && o.isActive && o.parentKey === pillar);
                if (!validCats.some(o => o.key === category)) {
                    setCategory('');
                }
            }
        } else {
            setCategory('');
        }
    }, [pillar, masterOptions, initialData]);

    // --- Initialization ---
    useEffect(() => {
        if (initialData && initialData.type === 'CONTENT') {
            setTitle(initialData.title);
            setDescription(initialData.description);
            setRemark(initialData.remark || '');
            setStartDate(initialData.startDate ? format(initialData.startDate, 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd'));
            setEndDate(initialData.endDate ? format(initialData.endDate, 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd'));
            setIsStock(!!initialData.isUnscheduled);
            setScheduledTime(initialData.scheduledTime || '');
            setStatus(initialData.status);
            setTags(initialData.tags || []);
            
            setChannelId(initialData.channelId || '');
            // Ensure array consistency for platforms
            setTargetPlatforms(Array.isArray(initialData.targetPlatforms) ? initialData.targetPlatforms : []);
            setPillar(initialData.pillar || '');
            
            // Handle Legacy vs Multi
            if (initialData.contentFormats && Array.isArray(initialData.contentFormats)) {
                setContentFormats(initialData.contentFormats as string[]);
            } else {
                setContentFormats([]);
            }
            
            setCategory(initialData.category || '');
            setPublishedLinks(initialData.publishedLinks || {});

            // Production Info Safety Check
            setShootDate(initialData.shootDate && isValid(new Date(initialData.shootDate)) ? format(initialData.shootDate, 'yyyy-MM-dd') : '');
            setShootLocation(initialData.shootLocation || '');
            setLocalPath(initialData.localPath || '');
            
            // Storage Hub ID & Drive Label (Auto-detect ID from storageConfigs if legacy content has driveLabel)
            const matchedHubId = initialData.storageHubId || (initialData.driveLabel ? storageConfigs.find(c => c.label === initialData.driveLabel)?.id : '');
            setStorageHubId(matchedHubId || '');
            setDriveLabel(initialData.driveLabel || '');

            setIdeaOwnerIds(initialData.ideaOwnerIds || []);
            setEditorIds(initialData.editorIds || []);
            setAssigneeIds(initialData.assigneeIds || []);
            
            setAssets(initialData.assets || []);
            setScriptId(initialData.scriptId); // Link script
            setProjectId(initialData.projectId || '');
            setPhaseId(initialData.phaseId || '');
            setWorkstream(initialData.workstream || 'CONTENT_ADS');
            setSubChecklistProgress(initialData.subChecklistProgress || {});
        } else {
            // Defaults for New Content
            setSubChecklistProgress({});
            setTitle(sourceScript?.title || '');
            setDescription(sourceScript ? `Script Link: ${sourceScript.title}` : '');
            setRemark('');
            const defaultDate = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd');
            setStartDate(defaultDate);
            setEndDate(defaultDate);
            setIsStock(false);
            setScheduledTime('');
            
            // DYNAMIC DEFAULT STATUS: Take the first one from sorted list
            const defaultStatus = statusOptions.find(o => o.isDefault)?.key || (statusOptions.length > 0 ? statusOptions[0].key : 'TODO');
            setStatus(defaultStatus);
        
            setTags(sourceScript?.tags || []);
            
            // When creating new content, do not default to any channel unless explicitly specified by sourceScript
            if (sourceScript?.channelId) {
                setChannelId(sourceScript.channelId);
            } else {
                setChannelId('');
            }

            setTargetPlatforms(['YOUTUBE', 'FACEBOOK', 'TIKTOK', 'INSTAGRAM']);
            setPillar('');
            
            const defaultFormat = formatOptions.find(o => o.isDefault)?.key || '';
            setContentFormats(defaultFormat ? [defaultFormat] : []);
            
            const defaultCat = sourceScript?.category || categoryOptions.find(o => o.isDefault)?.key || '';
            setCategory(defaultCat);

            setShootDate('');
            setShootLocation('');
            setLocalPath('');
            setDriveLabel('');
            setStorageHubId('');
            
            const initialIdeaOwners = sourceScript?.ideaOwnerId ? [sourceScript.ideaOwnerId] : (currentUser ? [currentUser.id] : []);
            setIdeaOwnerIds(initialIdeaOwners);
            setEditorIds([]);
            setAssigneeIds([]);
            setAssets([]);
            setPublishedLinks({});
            setScriptId(sourceScript?.id); // Linkage
            setProjectId('');
            setPhaseId('');
            setWorkstream('CONTENT_ADS');
        }
        setError('');
        setIsSaving(false);
    }, [initialData, selectedDate, sourceScript, channels, masterOptions]); 

    // --- Handlers ---
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        if (!title.trim()) {
            setError('อย่าลืมตั้งชื่อคอนเทนต์นะ!');
            return;
        }
        if (!channelId || channelId.trim() === '') {
            setError('กรุณาเลือกช่อง / แบรนด์ (Channel) ก่อนบันทึกรายการ (จำเป็น)');
            return;
        }
        if (!isStock && new Date(startDate) > new Date(endDate)) {
            setError('วันเริ่มต้องมาก่อนวันจบสิครับผม');
            return;
        }

        // Process any uncommitted tags from the tag field before saving
        let finalTags = tags;
        if (tagInputRef && tagInputRef.current) {
            const uncommitted = tagInputRef.current.getUncommittedText();
            if (uncommitted && !tags.includes(uncommitted)) {
                finalTags = [...tags, uncommitted];
                setTags(finalTags);
                tagInputRef.current.clearInput();
            }
        }

        setIsSaving(true); // Start loading

        try {
            // 1. Date Conversion (Fix Timezone issues by using explicit construction)
            const [sy, sm, sd] = startDate.split('-').map(Number);
            const startObj = new Date(sy, sm - 1, sd);
            
            const [ey, em, ed] = endDate.split('-').map(Number);
            const endObj = new Date(ey, em - 1, ed);

            // 2. Production Date Conversion (Must be precise for Trip Grouping)
            let finalShootDate = undefined;
            if (shootDate) {
                const [shy, shm, shd] = shootDate.split('-').map(Number);
                finalShootDate = new Date(shy, shm - 1, shd);
            }

            const newTask: Task = {
                id: initialData ? initialData.id : crypto.randomUUID(),
                type: 'CONTENT',
                title,
                description,
                remark,
                status: status as Status,
                tags: finalTags,
                
                // Dates
                startDate: startObj,
                endDate: endObj,
                isUnscheduled: isStock,
                scheduledTime: scheduledTime || undefined,

                // Content Fields (Crucial for Weekly Quests)
                channelId,
                targetPlatforms: targetPlatforms, // Array format is key for Quest Matching
                pillar: pillar as ContentPillar,
                contentFormats: contentFormats, // New Multi
                category,
                publishedLinks,

                // Production Info (Crucial for Trip Manager)
                shootDate: finalShootDate,
                shootLocation: shootLocation.trim() || undefined,
                localPath: localPath.trim() || undefined,
                driveLabel: driveLabel || undefined,
                storageHubId: storageHubId || undefined,

                // People
                ideaOwnerIds,
                editorIds,
                assigneeIds, // Support

                // Assets, Script & Project Linkage
                assets,   
                scriptId, // Linkage
                projectId: projectId || null,
                phaseId: projectId ? (phaseId || null) : null,
                workstream: workstream || 'CONTENT_ADS',

                // Preserve queue & soft status
                isInShootQueue: initialData?.isInShootQueue || false,
                shootTripId: initialData?.shootTripId,
                shootTimeStart: initialData?.shootTimeStart,
                shootTimeEnd: initialData?.shootTimeEnd,
                shootNotes: initialData?.shootNotes,
                isSoftFinished: initialData?.isSoftFinished,
                subChecklistProgress: subChecklistProgress || {},
            };

            await onSave(newTask as Task); // Wait for save (usually async in parent wrapper)
        } catch (err) {
            console.error(err);
            setError('Save failed');
        } finally {
            setIsSaving(false); // Stop loading
        }
    };

    const togglePlatform = (p: Platform) => {
        setTargetPlatforms(prev => prev.includes(p) ? prev.filter(item => item !== p) : [...prev, p]);
    };

    const handleLinkChange = (platform: string, url: string) => {
        setPublishedLinks(prev => ({ ...prev, [platform]: url }));
    };

    const toggleUserSelection = (userId: string, currentList: string[], setter: React.Dispatch<React.SetStateAction<string[]>>) => {
        setter(prev => prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]);
    };

    const addAsset = (newAsset: TaskAsset) => setAssets(prev => [...prev, newAsset]);
    const removeAsset = (id: string) => setAssets(prev => prev.filter(a => a.id !== id));
    const updateAsset = (updatedAsset: TaskAsset) =>
        setAssets(prev => prev.map(a => (a.id === updatedAsset.id ? updatedAsset : a)));

    return {
        // State
        title, setTitle,
        description, setDescription,
        remark, setRemark,
        startDate, setStartDate,
        endDate, setEndDate,
        isStock, setIsStock,
        scheduledTime, setScheduledTime,
        status, setStatus,
        tags, setTags,
        
        channelId, setChannelId,
        targetPlatforms, 
        pillar, setPillar,
        contentFormats, setContentFormats,
        category, setCategory,
        publishedLinks, handleLinkChange,

        shootDate, setShootDate,
        shootLocation, setShootLocation,
        localPath, setLocalPath,
        driveLabel, setDriveLabel,
        storageHubId, setStorageHubId,

        ideaOwnerIds, setIdeaOwnerIds,
        editorIds, setEditorIds,
        assigneeIds, setAssigneeIds,
        assets, 
        scriptId, setScriptId,
        projectId, setProjectId,
        phaseId, setPhaseId,
        workstream, setWorkstream,
        subChecklistProgress, setSubChecklistProgress,

        error,
        isSaving, // EXPORTED
        
        // Options
        formatOptions,
        pillarOptions,
        categoryOptions,
        statusOptions,

        // Actions
        handleSubmit,
        togglePlatform,
        toggleUserSelection,
        addAsset,
        removeAsset,
        updateAsset
    };
};