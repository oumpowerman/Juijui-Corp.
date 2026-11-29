import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useToast } from '../context/ToastContext';
import { format, addMonths } from 'date-fns';
import { BackupOptions, StorageStats } from '../types';
import { getActiveOrgIdSync, DEFAULT_ORG_ID } from '../lib/tenantStorage';

const STORAGE_LIMIT = 1073741824; // 1 GB in Bytes (Quota limit example)
const KNOWN_SUBFOLDERS = ['channels', 'inventory', 'proofs', 'finance', 'duty', 'chat', 'avatars'];

/**
 * Helper to list all files belonging to a specific organization in a bucket.
 * - Always scans `orgs/{orgId}` and its immediate subfolders.
 * - Only if `orgId === DEFAULT_ORG_ID`, also scans legacy root files & legacy root subfolders (excluding `orgs`).
 */
async function listTenantBucketFiles(
    bucket: string,
    orgId: string
): Promise<{ bucket: string; name: string; size: number }[]> {
    const collected: { bucket: string; name: string; size: number }[] = [];
    const orgPrefix = `orgs/${orgId}`;

    const scanFolder = async (folderPath: string, depth: number = 0) => {
        const { data, error } = await supabase.storage.from(bucket).list(folderPath, { limit: 1000 });
        if (error || !data) return;

        for (const item of data) {
            if (!item.name || item.name === '.emptyFolderPlaceholder') continue;
            const fullPath = folderPath ? `${folderPath}/${item.name}` : item.name;

            // In Supabase storage.list, folders typically have id === null or metadata === null
            const isFolder = !item.id && !item.metadata;
            if (isFolder) {
                // Never allow scanning into `orgs` from root (tenant isolation guard)
                if (!folderPath && item.name === 'orgs') continue;
                if (depth < 2) {
                    await scanFolder(fullPath, depth + 1);
                }
            } else {
                collected.push({
                    bucket,
                    name: fullPath,
                    size: item.metadata?.size || 0
                });
            }
        }
    };

    // 1. Scan tenant's dedicated directory `orgs/{orgId}`
    await scanFolder(orgPrefix, 0);

    // 2. If Primary Organization, also scan legacy root files and legacy folders (excluding `orgs/`)
    if (orgId === DEFAULT_ORG_ID) {
        await scanFolder('', 0);
    }

    return collected;
}

export const useMaintenance = () => {
    const { showToast } = useToast();
    
    // --- STATE ---
    const [isExporting, setIsExporting] = useState(false);
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [isCleaning, setIsCleaning] = useState(false);
    const [isCalculatingStorage, setIsCalculatingStorage] = useState(false);
    const [isRestoring, setIsRestoring] = useState(false);
    const [restoreProgress, setRestoreProgress] = useState(0);
    
    const [backupData, setBackupData] = useState<any>(null);
    const [hasBackedUp, setHasBackedUp] = useState(false);

    // Analysis Result
    const [analysisResult, setAnalysisResult] = useState<{
        chatCount: number;
        taskCount: number;
        logCount: number; // Task Logs + Game Logs
        notifCount: number;
        totalItems: number;
        orphanedFiles?: {
            count: number;
            size: number;
            files: { bucket: string; name: string }[];
        };
    } | null>(null);
    
    // Storage Health
    const [storageStats, setStorageStats] = useState<StorageStats>({ 
        usedBytes: 0, 
        fileBytes: 0,
        dbBytes: 0,
        fileCount: 0, 
        limitBytes: STORAGE_LIMIT 
    });

    // --- 1. STORAGE CALCULATOR (TENANT-SCOPED) ---
    const fetchStorageStats = async () => {
        setIsCalculatingStorage(true);
        try {
            const activeOrgId = getActiveOrgIdSync();
            let fileTotalBytes = 0;
            let totalFiles = 0;

            const buckets = ['chat-files', 'avatars', 'proofs']; 
            
            for (const bucket of buckets) {
                const tenantFiles = await listTenantBucketFiles(bucket, activeOrgId);
                totalFiles += tenantFiles.length;
                fileTotalBytes += tenantFiles.reduce((acc, file) => acc + file.size, 0);
            }

            const { count: logRows } = await supabase.from('task_logs').select('id', { count: 'exact', head: true }).eq('org_id', activeOrgId);
            const { count: msgRows } = await supabase.from('team_messages').select('id', { count: 'exact', head: true }).eq('org_id', activeOrgId);
            const estimatedDbBytes = ((logRows || 0) * 500) + ((msgRows || 0) * 1000); 

            setStorageStats({
                usedBytes: fileTotalBytes + estimatedDbBytes,
                fileBytes: fileTotalBytes,
                dbBytes: estimatedDbBytes,
                fileCount: totalFiles,
                limitBytes: STORAGE_LIMIT
            });
        } catch (err) {
            console.error("Storage check failed", err);
        } finally {
            setIsCalculatingStorage(false);
        }
    };

    // Reset state on workspace switch
    useEffect(() => {
        const handleWorkspaceSwitch = () => {
            setAnalysisResult(null);
            setBackupData(null);
            setHasBackedUp(false);
            fetchStorageStats();
        };
        window.addEventListener('org-workspace-switched', handleWorkspaceSwitch);
        return () => window.removeEventListener('org-workspace-switched', handleWorkspaceSwitch);
    }, []);

    // --- 2. BACKUP SYSTEM ---
    const prepareBackup = async (options: BackupOptions & { logs?: boolean, finance?: boolean }) => {
        setIsExporting(true);
        try {
            const activeOrgId = getActiveOrgIdSync();
            const dataToBackup: any = {
                exportedAt: new Date().toISOString(),
                meta: {
                    version: '2.0',
                    orgId: activeOrgId,
                    included: Object.keys(options).filter(k => options[k as keyof typeof options])
                },
                data: {}
            };

            const promises = [];

            if (options.tasks) {
                promises.push(supabase.from('tasks').select('*').eq('org_id', activeOrgId).then(res => dataToBackup.data.tasks = res.data || []));
            }
            if (options.contents) {
                promises.push(supabase.from('contents').select('*').eq('org_id', activeOrgId).then(res => dataToBackup.data.contents = res.data || []));
            }
            if (options.chats) {
                promises.push(supabase.from('team_messages').select('*').eq('org_id', activeOrgId).then(res => dataToBackup.data.chats = res.data || []));
            }
            if (options.profiles) {
                promises.push(supabase.from('profiles').select('*').eq('current_org_id', activeOrgId).then(res => dataToBackup.data.profiles = res.data || []));
            }
            
            if (options.logs) {
                 promises.push(supabase.from('task_logs').select('*').eq('org_id', activeOrgId).then(res => dataToBackup.data.task_logs = res.data || []));
                 promises.push(supabase.from('game_logs').select('*').eq('org_id', activeOrgId).then(res => dataToBackup.data.game_logs = res.data || []));
                 promises.push(supabase.from('notifications').select('*').eq('org_id', activeOrgId).then(res => dataToBackup.data.notifications = res.data || []));
            }

            if (options.finance !== false) {
                 promises.push(supabase.from('finance_transactions').select('*').eq('org_id', activeOrgId).then(res => dataToBackup.data.finance = res.data || []));
            }

            await Promise.all(promises);
            
            setBackupData(dataToBackup);
            return dataToBackup;
        } catch (err: any) {
            showToast('เตรียมไฟล์ Backup ล้มเหลว: ' + err.message, 'error');
            return null;
        } finally {
            setIsExporting(false);
        }
    };

    const downloadBackupFile = (data: any) => {
        if (!data) return;
        try {
            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(data, null, 2));
            const downloadAnchorNode = document.createElement('a');
            downloadAnchorNode.setAttribute("href", dataStr);
            downloadAnchorNode.setAttribute("download", `juijui_full_backup_${format(new Date(), 'yyyy-MM-dd')}.json`);
            document.body.appendChild(downloadAnchorNode);
            downloadAnchorNode.click();
            downloadAnchorNode.remove();
            setHasBackedUp(true);
            showToast('ดาวน์โหลดเรียบร้อย', 'success');
        } catch (err) {
            showToast('ดาวน์โหลดล้มเหลว', 'error');
        }
    };

    // --- 3. CLEANUP SYSTEM (TENANT-ISOLATED) ---
    const scanOrphanedFiles = async () => {
        setIsAnalyzing(true);
        try {
            const activeOrgId = getActiveOrgIdSync();
            const buckets = ['chat-files', 'avatars', 'proofs'];
            let allStorageFiles: { bucket: string; name: string; size: number }[] = [];
            
            // 1. List only files belonging to this organization (plus legacy root files if primary org)
            for (const bucket of buckets) {
                const tenantFiles = await listTenantBucketFiles(bucket, activeOrgId);
                allStorageFiles = [...allStorageFiles, ...tenantFiles];
            }

            // 2. Get all URLs from DB explicitly filtered to current organization to compare
            const [profiles, inventory, duties, messages, channels, attendanceLogs, leaveRequests, payrollSlips, financeTx] = await Promise.all([
                supabase.from('profiles').select('avatar_url'),
                supabase.from('inventory_items').select('image_url').eq('org_id', activeOrgId),
                supabase.from('duties').select('proof_image_url, appeal_proof_url').eq('org_id', activeOrgId),
                supabase.from('team_messages').select('content').eq('org_id', activeOrgId).filter('message_type', 'in', '("IMAGE","FILE")'),
                supabase.from('channels').select('logo_url').eq('org_id', activeOrgId),
                supabase.from('attendance_logs').select('attachment_urls').eq('org_id', activeOrgId),
                supabase.from('leave_requests').select('attachment_urls').eq('org_id', activeOrgId),
                supabase.from('payroll_slips').select('transfer_slip_url').eq('org_id', activeOrgId),
                supabase.from('finance_transactions').select('receipt_url').eq('org_id', activeOrgId)
            ]);

            const usedUrls = new Set<string>();
            profiles.data?.forEach(p => p.avatar_url && usedUrls.add(p.avatar_url));
            inventory.data?.forEach(i => i.image_url && usedUrls.add(i.image_url));
            duties.data?.forEach(d => {
                d.proof_image_url && usedUrls.add(d.proof_image_url);
                d.appeal_proof_url && usedUrls.add(d.appeal_proof_url);
            });
            messages.data?.forEach(m => m.content && usedUrls.add(m.content));
            channels.data?.forEach(c => c.logo_url && usedUrls.add(c.logo_url));
            attendanceLogs.data?.forEach((l: any) => {
                if (Array.isArray(l.attachment_urls)) {
                    l.attachment_urls.forEach((u: string) => u && usedUrls.add(u));
                }
            });
            leaveRequests.data?.forEach((l: any) => {
                if (Array.isArray(l.attachment_urls)) {
                    l.attachment_urls.forEach((u: string) => u && usedUrls.add(u));
                }
            });
            payrollSlips.data?.forEach((s: any) => s.transfer_slip_url && usedUrls.add(s.transfer_slip_url));
            financeTx.data?.forEach((f: any) => f.receipt_url && usedUrls.add(f.receipt_url));

            const usedUrlArray = Array.from(usedUrls);

            // 3. Filter orphaned files strictly within allowed scope
            const orphaned = allStorageFiles.filter(file => {
                // Extra safety guard: never allow non-matching `orgs/{other}` paths
                if (file.name.startsWith('orgs/') && !file.name.startsWith(`orgs/${activeOrgId}/`)) {
                    return false;
                }
                const baseName = file.name.split('/').pop() || file.name;
                return !usedUrlArray.some(url => url.includes(file.name) || url.includes(baseName));
            });

            setAnalysisResult(prev => ({
                chatCount: prev?.chatCount || 0,
                taskCount: prev?.taskCount || 0,
                logCount: prev?.logCount || 0,
                notifCount: prev?.notifCount || 0,
                totalItems: (prev?.totalItems || 0) + orphaned.length,
                orphanedFiles: {
                    count: orphaned.length,
                    size: orphaned.reduce((acc, f) => acc + f.size, 0),
                    files: orphaned.map(f => ({ bucket: f.bucket, name: f.name }))
                }
            }));

            return true;
        } catch (err) {
            console.error("Orphaned scan failed", err);
            showToast('สแกนไฟล์ขยะล้มเหลว', 'error');
            return false;
        } finally {
            setIsAnalyzing(false);
        }
    };

    const purgeStorage = async () => {
        if (!analysisResult?.orphanedFiles) return;
        setIsCleaning(true);
        try {
            const activeOrgId = getActiveOrgIdSync();
            const { files } = analysisResult.orphanedFiles;
            
            // Group by bucket for efficient deletion, with strict tenant path guard
            const grouped = files.reduce((acc, f) => {
                if (f.name.startsWith('orgs/') && !f.name.startsWith(`orgs/${activeOrgId}/`)) {
                    return acc;
                }
                if (activeOrgId !== DEFAULT_ORG_ID && !f.name.startsWith(`orgs/${activeOrgId}/`)) {
                    return acc;
                }
                if (!acc[f.bucket]) acc[f.bucket] = [];
                acc[f.bucket].push(f.name);
                return acc;
            }, {} as Record<string, string[]>);

            for (const bucket in grouped) {
                if (grouped[bucket].length === 0) continue;
                const { error } = await supabase.storage.from(bucket).remove(grouped[bucket]);
                if (error) console.error(`Failed to purge ${bucket}`, error);
            }

            showToast(`ล้างไฟล์ขยะใน Storage เรียบร้อย (${files.length} รายการ)`, 'success');
            setAnalysisResult(null);
            fetchStorageStats();
        } catch (err) {
            showToast('ล้างไฟล์ขยะล้มเหลว', 'error');
        } finally {
            setIsCleaning(false);
        }
    };

    const analyzeOldData = async (months: number, targetStatuses: string[] = ['DONE', 'REJECTED', 'CANCELLED']) => {
        setIsAnalyzing(true);
        try {
            const activeOrgId = getActiveOrgIdSync();
            const cutoffDate = addMonths(new Date(), -months).toISOString();

            // 1. Logs (Org-Scoped)
            const { count: taskLogCount } = await supabase.from('task_logs').select('*', { count: 'exact', head: true }).eq('org_id', activeOrgId).lt('created_at', cutoffDate);
            const { count: gameLogCount } = await supabase.from('game_logs').select('*', { count: 'exact', head: true }).eq('org_id', activeOrgId).lt('created_at', cutoffDate);
            
            // 2. Notifications (Org-Scoped)
            const { count: notifCount } = await supabase.from('notifications').select('*', { count: 'exact', head: true }).eq('org_id', activeOrgId).lt('created_at', cutoffDate);

            // 3. Chats (Org-Scoped)
            const { count: chatCount } = await supabase.from('team_messages').select('*', { count: 'exact', head: true }).eq('org_id', activeOrgId).lt('created_at', cutoffDate);
            
            // 4. Tasks/Contents (Org-Scoped)
            const { count: contentCount } = await supabase
                .from('contents')
                .select('*', { count: 'exact', head: true })
                .eq('org_id', activeOrgId)
                .lt('end_date', cutoffDate)
                .in('status', targetStatuses);
            
            // Check Tasks table too if separate
            const { count: taskCount } = await supabase
                .from('tasks')
                .select('*', { count: 'exact', head: true })
                .eq('org_id', activeOrgId)
                .lt('end_date', cutoffDate)
                .in('status', targetStatuses);

            const totalLogs = (taskLogCount || 0) + (gameLogCount || 0);
            const totalTasks = (contentCount || 0) + (taskCount || 0);

            setAnalysisResult({
                chatCount: chatCount || 0,
                taskCount: totalTasks,
                logCount: totalLogs,
                notifCount: notifCount || 0,
                totalItems: (chatCount || 0) + totalTasks + totalLogs + (notifCount || 0)
            });
            return true;
        } catch (err: any) {
            showToast('สแกนข้อมูลไม่สำเร็จ', 'error');
            return false;
        } finally {
            setIsAnalyzing(false);
        }
    };

    // Updated: Accept `categories` to selectively clean within current organization
    const performCleanup = async (
        months: number, 
        targetStatuses: string[], 
        categories: { logs: boolean, chats: boolean, tasks: boolean, notifs: boolean }
    ) => {
        setIsCleaning(true);
        try {
            const activeOrgId = getActiveOrgIdSync();
            const cutoffDate = addMonths(new Date(), -months).toISOString();
            
            // 1. Delete Logs (Org-Scoped)
            if (categories.logs) {
                await supabase.from('task_logs').delete().eq('org_id', activeOrgId).lt('created_at', cutoffDate);
                await supabase.from('game_logs').delete().eq('org_id', activeOrgId).lt('created_at', cutoffDate);
            }

            // 2. Delete Notifications (Org-Scoped)
            if (categories.notifs) {
                await supabase.from('notifications').delete().eq('org_id', activeOrgId).lt('created_at', cutoffDate);
            }
            
            // 3. Delete Chats (Org-Scoped)
            if (categories.chats) {
                await supabase.from('team_messages').delete().eq('org_id', activeOrgId).lt('created_at', cutoffDate);
            }

            // 4. Delete Core Data (Tasks/Contents Org-Scoped)
            if (categories.tasks) {
                await supabase.from('contents').delete().eq('org_id', activeOrgId).lt('end_date', cutoffDate).in('status', targetStatuses);
                await supabase.from('tasks').delete().eq('org_id', activeOrgId).lt('end_date', cutoffDate).in('status', targetStatuses);
            }

            // * SAFEGUARD: Never delete 'finance_transactions' automatically here *

            showToast(`ล้างข้อมูลเก่าเรียบร้อย! พื้นที่ว่างขึ้นเยอะเลย`, 'success');
            setAnalysisResult(null); 
            fetchStorageStats(); 
            
            return true;
        } catch (err: any) {
            showToast('ล้างข้อมูลล้มเหลว: ' + err.message, 'error');
            return false;
        } finally {
            setIsCleaning(false);
        }
    };

    const resetAnalysis = () => {
        setAnalysisResult(null);
    }

    // --- 4. RESTORE SYSTEM ---
    const restoreFromBackup = async (file: File) => {
        setIsRestoring(true);
        setRestoreProgress(0);
        try {
            const text = await file.text();
            const backup = JSON.parse(text);

            if (!backup.data || !backup.meta) {
                throw new Error('รูปแบบไฟล์ Backup ไม่ถูกต้อง');
            }

            const tables = Object.keys(backup.data);
            const totalTables = tables.length;
            let completedTables = 0;

            // Order matters for Foreign Keys
            const order = ['profiles', 'tasks', 'contents', 'team_messages', 'task_logs', 'game_logs', 'notifications', 'finance_transactions'];
            const sortedTables = tables.sort((a, b) => {
                const idxA = order.indexOf(a);
                const idxB = order.indexOf(b);
                return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
            });

            for (const table of sortedTables) {
                const rows = backup.data[table];
                if (rows && rows.length > 0) {
                    // Chunking for large datasets
                    const chunkSize = 100;
                    for (let i = 0; i < rows.length; i += chunkSize) {
                        const chunk = rows.slice(i, i + chunkSize);
                        const { error } = await supabase.from(table).upsert(chunk);
                        if (error) {
                            console.error(`Error restoring ${table}:`, error);
                            // Continue with other chunks/tables but log error
                        }
                    }
                }
                completedTables++;
                setRestoreProgress(Math.round((completedTables / totalTables) * 100));
            }

            showToast('กู้คืนข้อมูลเรียบร้อยแล้ว ✅', 'success');
            return true;
        } catch (err: any) {
            console.error("Restore failed", err);
            showToast('กู้คืนข้อมูลล้มเหลว: ' + err.message, 'error');
            return false;
        } finally {
            setIsRestoring(false);
            setRestoreProgress(0);
        }
    };

    return {
        storageStats, isCalculatingStorage,
        isExporting, hasBackedUp, backupData,
        isAnalyzing, analysisResult,
        isCleaning, isRestoring, restoreProgress,
        fetchStorageStats,
        prepareBackup, 
        downloadBackupFile, 
        analyzeOldData, 
        performCleanup, 
        scanOrphanedFiles,
        purgeStorage,
        restoreFromBackup,
        resetAnalysis,
        setBackupData
    };
};
