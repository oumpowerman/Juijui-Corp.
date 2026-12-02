import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { User, WorkStatus } from '../types';
import { useToast } from './ToastContext';
import { useGlobalDialog } from './GlobalDialogContext';
import { subDays, format } from 'date-fns';
import { mapAttendanceLog } from '../hooks/attendance/shared';
import { calculateLevel } from '../lib/gameLogic';
import { mapCompanyFromDB } from '../hooks/useCompanies';
import { getActiveOrgIdSync, getExplicitActiveOrgIdSync } from '../lib/tenantStorage';
import { PRIMARY_DEFAULT_ORG_ID } from '../lib/multiTenantMigrationSql';

interface UserSessionContextType {
    isReady: boolean;
    currentUserProfile: User | null;
    allUsers: User[];
    activeUsers: User[];
    attendanceLogs: any[];
    leaveRequests: any[];
    otRequests: any[];
    
    // Auth Actions
    fetchProfile: () => Promise<User | null>;
    updateProfile: (updates: Partial<User>, avatarFile?: File) => Promise<boolean>;
    
    // Data Actions
    refreshAttendance: () => Promise<void>;
    refreshLeaves: () => Promise<void>;
    refreshOTRequests: () => Promise<void>;
    
    // Team Actions
    fetchTeamMembers: () => Promise<void>;
    fetchMissingProfiles: (userIds: string[]) => Promise<User[]>;
    approveMember: (userId: string) => Promise<void>;
    removeMember: (userId: string) => Promise<void>;
    toggleUserStatus: (userId: string, currentStatus: boolean) => Promise<void>;
    updateMember: (userId: string, updates: any) => Promise<boolean>;
    adjustStatsLocally: (userId: string, adjustments: { hp?: number, xp?: number, points?: number }) => void;
    setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
}

const UserSessionContext = createContext<UserSessionContextType | undefined>(undefined);

// --- MAPPERS (Pure functions outside the component for maximum stability) ---
const mapProfileToUser = (data: any): User => ({
    id: data.id,
    email: data.email,
    name: data.full_name || 'Unknown User',
    role: data.role,
    avatarUrl: data.avatar_url || '',
    position: data.position || 'Member',
    phoneNumber: data.phone_number || '',
    bio: data.bio || '',
    feeling: data.feeling || '',
    isApproved: data.is_approved,
    isActive: data.is_active !== false,
    status: data.status || (data.is_active !== false ? 'ACTIVE' : 'INACTIVE'),
    xp: data.xp || 0,
    level: data.level || 1,
    availablePoints: data.available_points || 0,
    hp: data.hp ?? 100,
    maxHp: data.max_hp || 100,
    deathCount: data.death_count || 0,
    hpDepletedAt: data.hp_depleted_at ? new Date(data.hp_depleted_at) : null,
    workStatus: (data.work_status as WorkStatus) || 'ONLINE',
    leaveStartDate: data.leave_start_date ? new Date(data.leave_start_date) : null,
    leaveEndDate: data.leave_end_date ? new Date(data.leave_end_date) : null,
    lastReadChatAt: data.last_read_chat_at ? new Date(data.last_read_chat_at) : new Date(0),
    lastReadNotificationAt: data.last_read_notification_at ? new Date(data.last_read_notification_at) : new Date(0),
    workDays: data.work_days || [1, 2, 3, 4, 5],
    baseSalary: data.base_salary || 0,
    bankAccount: data.bank_account || '',
    bankName: data.bank_name || '',
    ssoIncluded: data.sso_included !== false,
    taxType: data.tax_type || 'WHT_3',
    lineUserId: data.line_user_id || '',
    equippedFrameId: data.equipped_frame_id || '',
    ownedFrameIds: data.owned_frame_ids || [],
    equippedBgId: data.equipped_bg_id || 'bg-pastel-wave',
    ownedBgIds: data.owned_bg_ids || ['bg-pastel-wave'],
    startDate: data.start_date ? new Date(data.start_date) : undefined,
    createdAt: data.created_at ? new Date(data.created_at) : undefined,
    employmentType: data.employment_type || 'FULL_TIME',
    waveBgEnabled: data.wave_bg_enabled !== false,
    ultimateWorkroomEnabled: data.ultimate_workroom_enabled !== false,
    emoji: data.emoji || '',
    isSuperAdmin: Boolean(data.is_super_admin) || (data.email || '').toLowerCase() === 'dramaeveryday222@gmail.com',
    currentOrgId: data.current_org_id || data.company_org_id || data.currentOrgId || null,
    companyId: data.company_id || data.companyId || null,
    company: data.companies ? mapCompanyFromDB(data.companies) : (data.company || null),
    firstName: data.first_name || '',
    lastName: data.last_name || '',
    nickname: data.nickname || '',
    username: data.username || '',
    acceptedTermsVersion: data.accepted_terms_version || 0,
    acceptedTermsAt: data.accepted_terms_at ? new Date(data.accepted_terms_at) : null,
    appVersion: data.app_version || '1.0.0',
    settings: data.settings && typeof data.settings === 'object' ? data.settings : null
});

const mapDBToUserUpdates = (u: any): Partial<User> => {
    const updates: Partial<User> = {};
    if ('full_name' in u) updates.name = u.full_name;
    if ('role' in u) updates.role = u.role;
    if ('avatar_url' in u) updates.avatarUrl = u.avatar_url;
    if ('position' in u) updates.position = u.position;
    if ('phone_number' in u) updates.phoneNumber = u.phone_number;
    if ('bio' in u) updates.bio = u.bio;
    if ('feeling' in u) updates.feeling = u.feeling;
    if ('is_approved' in u) updates.isApproved = u.is_approved;
    if ('is_active' in u) updates.isActive = u.is_active;
    if ('status' in u) updates.status = u.status;
    if ('xp' in u) updates.xp = u.xp;
    if ('level' in u) updates.level = u.level;
    if ('available_points' in u) updates.availablePoints = u.available_points;
    if ('hp' in u) updates.hp = u.hp;
    if ('max_hp' in u) updates.maxHp = u.max_hp;
    if ('death_count' in u) updates.deathCount = u.death_count;
    if ('hp_depleted_at' in u) updates.hpDepletedAt = u.hp_depleted_at ? new Date(u.hp_depleted_at) : null;
    if ('work_status' in u) updates.workStatus = u.work_status;
    if ('work_days' in u) updates.workDays = u.work_days;
    if ('base_salary' in u) updates.baseSalary = u.base_salary;
    if ('bank_account' in u) updates.bankAccount = u.bank_account;
    if ('bank_name' in u) updates.bankName = u.bank_name;
    if ('sso_included' in u) updates.ssoIncluded = u.sso_included;
    if ('tax_type' in u) updates.taxType = u.tax_type;
    if ('line_user_id' in u) updates.lineUserId = u.line_user_id;
    if ('company_id' in u) updates.companyId = u.company_id;
    if ('companies' in u) updates.company = u.companies ? mapCompanyFromDB(u.companies) : null;
    if ('equipped_frame_id' in u) updates.equippedFrameId = u.equipped_frame_id;
    if ('owned_frame_ids' in u) updates.ownedFrameIds = u.owned_frame_ids;
    if ('equipped_bg_id' in u) updates.equippedBgId = u.equipped_bg_id;
    if ('owned_bg_ids' in u) updates.ownedBgIds = u.owned_bg_ids;
    if ('wave_bg_enabled' in u) updates.waveBgEnabled = u.wave_bg_enabled;
    if ('ultimate_workroom_enabled' in u) updates.ultimateWorkroomEnabled = u.ultimate_workroom_enabled;
    if ('emoji' in u) updates.emoji = u.emoji;
    if ('first_name' in u) updates.firstName = u.first_name;
    if ('last_name' in u) updates.lastName = u.last_name;
    if ('nickname' in u) updates.nickname = u.nickname;
    if ('username' in u) updates.username = u.username;
    if ('accepted_terms_version' in u) updates.acceptedTermsVersion = u.accepted_terms_version;
    if ('accepted_terms_at' in u) updates.acceptedTermsAt = u.accepted_terms_at ? new Date(u.accepted_terms_at) : null;
    if ('start_date' in u) updates.startDate = u.start_date ? new Date(u.start_date) : undefined;
    if ('employment_type' in u) updates.employmentType = u.employment_type;
    if ('last_read_chat_at' in u) updates.lastReadChatAt = u.last_read_chat_at ? new Date(u.last_read_chat_at) : new Date(0);
    if ('last_read_notification_at' in u) updates.lastReadNotificationAt = u.last_read_notification_at ? new Date(u.last_read_notification_at) : new Date(0);
    if ('app_version' in u) updates.appVersion = u.app_version;
    if ('settings' in u) updates.settings = u.settings;
    return updates;
};

const mapLeaveRequest = (data: any) => ({
    id: data.id,
    userId: data.user_id,
    type: data.type,
    leaveType: data.type,
    startDate: new Date(data.start_date),
    endDate: new Date(data.end_date),
    reason: data.reason,
    attachmentUrls: data.attachment_urls || [],
    status: data.status,
    approverId: data.approver_id,
    createdAt: new Date(data.created_at),
    rejectionReason: data.rejection_reason,
    isHalfDay: data.is_half_day,
    halfDaySession: data.half_day_session,
    is_fixed: data.is_fixed,
    isFixed: data.is_fixed
});

const mapOtRequest = (data: any) => ({
    id: data.id,
    userId: data.user_id,
    date: data.date,
    startTime: data.start_time,
    endTime: data.end_time,
    durationHours: Number(data.duration_hours || 0),
    reason: data.reason,
    type: data.type,
    status: data.status,
    approvedBy: data.approved_by,
    approvedAt: data.approved_at ? new Date(data.approved_at) : undefined,
    rejectionReason: data.rejection_reason,
    baseSalaryAtTime: data.base_salary_at_time ? Number(data.base_salary_at_time) : undefined,
    computedPayout: Number(data.computed_payout || 0),
    createdAt: new Date(data.created_at),
    attachmentUrls: data.attachment_urls || [],
    isFixed: !!data.is_fixed
});

export const UserSessionProvider: React.FC<{ sessionUser: any, children: React.ReactNode }> = ({ sessionUser, children }) => {
    const [isReady, setIsReady] = useState(false);
    const [currentUserProfile, setCurrentUserProfile] = useState<User | null>(null);
    const [allUsers, setAllUsers] = useState<User[]>([]);
    const activeUsers = React.useMemo(() => allUsers.filter(u => u.isActive), [allUsers]);
    const [attendanceLogs, setAttendanceLogs] = useState<any[]>([]);
    const [leaveRequests, setLeaveRequests] = useState<any[]>([]);
    const [otRequests, setOtRequests] = useState<any[]>([]);
    
    const { showToast } = useToast();
    const { showConfirm, showAlert } = useGlobalDialog();

    // Cache for missing profiles to avoid redundant network calls
    const missingProfilesCacheRef = React.useRef<Map<string, User | null>>(new Map());
    const inflightFetchRef = React.useRef<Map<string, Promise<User | null>>>(new Map());

    // --- ON-DEMAND FETCH FOR MISSING/INACTIVE PROFILES ---
    const fetchMissingProfiles = useCallback(async (userIds: string[]): Promise<User[]> => {
        if (!userIds || userIds.length === 0) return [];
        
        // Filter out IDs that already exist in allUsers or are invalid
        const neededIds = userIds.filter(id => {
            if (!id) return false;
            return !allUsers.some(u => u.id === id);
        });

        if (neededIds.length === 0) {
            return allUsers.filter(u => userIds.includes(u.id));
        }

        // Check which ones are already cached in ref
        const uncachedIds: string[] = [];
        const cachedUsers: User[] = [];

        neededIds.forEach(id => {
            if (missingProfilesCacheRef.current.has(id)) {
                const cached = missingProfilesCacheRef.current.get(id);
                if (cached) cachedUsers.push(cached);
            } else {
                uncachedIds.push(id);
            }
        });

        let newlyFetchedUsers: User[] = [];

        if (uncachedIds.length > 0) {
            try {
                const { data, error } = await supabase
                    .from('profiles')
                    .select('*')
                    .in('id', uncachedIds);

                if (error) {
                    console.error('Error fetching missing profiles:', error);
                } else if (data) {
                    const fetchedUsers = data.map(mapProfileToUser);
                    newlyFetchedUsers = fetchedUsers;
                    
                    // Update cache
                    uncachedIds.forEach(id => {
                        const found = fetchedUsers.find(u => u.id === id);
                        missingProfilesCacheRef.current.set(id, found || null);
                    });

                    if (fetchedUsers.length > 0) {
                        setAllUsers(prev => {
                            const map = new Map<string, User>();
                            prev.forEach(u => map.set(u.id, u));
                            fetchedUsers.forEach(u => map.set(u.id, u));
                            return Array.from(map.values());
                        });
                    }
                }
            } catch (err) {
                console.error('Failed to fetch missing profiles:', err);
            }
        }

        const resultMap = new Map<string, User>();
        allUsers.filter(u => userIds.includes(u.id)).forEach(u => resultMap.set(u.id, u));
        cachedUsers.forEach(u => resultMap.set(u.id, u));
        newlyFetchedUsers.forEach(u => resultMap.set(u.id, u));
        return Array.from(resultMap.values());
    }, [allUsers]);

    // --- INITIAL BATCH FETCH ---
    const fetchInitialData = useCallback(async () => {
        if (!sessionUser?.id) return;

        try {
            const today = new Date();
            const thirtyDaysAgo = format(subDays(today, 30), 'yyyy-MM-dd');
            const sixtyDaysAgo = format(subDays(today, 60), 'yyyy-MM-dd');

            // Optimized Strategy:
            // Fetch ONLY active users and current user on initial startup
            const [activeProfilesRes, currentProfileRes] = await Promise.all([
                supabase.from('profiles').select('*').eq('is_active', true),
                supabase.from('profiles').select('*').eq('id', sessionUser.id).maybeSingle()
            ]);

            if (activeProfilesRes.error) throw activeProfilesRes.error;
            if (currentProfileRes.error) throw currentProfileRes.error;

            const activeData = activeProfilesRes.data || [];
            let currentData = currentProfileRes.data;

            if (!currentData) {
                const rawFullName =
                    sessionUser.user_metadata?.full_name ||
                    sessionUser.user_metadata?.name ||
                    (sessionUser.email ? sessionUser.email.split('@')[0] : 'ผู้ใช้งานใหม่');

                const nameParts = String(rawFullName).trim().split(/\s+/);
                const firstName = nameParts[0] || rawFullName;
                const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';
                const emailPrefix = sessionUser.email
                    ? sessionUser.email.split('@')[0].toLowerCase().replace(/[^a-z0-9_.]/g, '')
                    : 'user';
                const autoUsername = `${emailPrefix || 'user'}_${String(sessionUser.id).slice(0, 4)}`.toLowerCase();

                const newProfilePayload = {
                    id: sessionUser.id,
                    email: sessionUser.email || null,
                    username: autoUsername,
                    full_name: rawFullName,
                    first_name: firstName,
                    last_name: lastName,
                    nickname: firstName,
                    avatar_url:
                        sessionUser.user_metadata?.avatar_url ||
                        sessionUser.user_metadata?.picture ||
                        null,
                    role: 'MEMBER',
                    position: 'Creator',
                    is_approved: false,
                    is_active: true,
                    status: 'ACTIVE',
                    work_days: [1, 2, 3, 4, 5],
                    hp: 100,
                    max_hp: 100,
                    xp: 0,
                    level: 1,
                    available_points: 0,
                    death_count: 0,
                    emoji: '🚀',
                    accepted_terms_version: 99,
                    start_date: new Date().toISOString(),
                };

                if (sessionUser.id !== 'demo-sandbox-user-001') {
                    const { data: createdProfile, error: upsertErr } = await supabase
                        .from('profiles')
                        .upsert(newProfilePayload, { onConflict: 'id' })
                        .select('*')
                        .maybeSingle();

                    if (upsertErr) {
                        console.warn('Auto-create OAuth profile warning:', upsertErr.message);
                        currentData = newProfilePayload;
                    } else {
                        currentData = createdProfile || newProfilePayload;
                    }
                } else {
                    currentData = newProfilePayload;
                }
            }

            const resolvedOrgId =
                getExplicitActiveOrgIdSync() ||
                currentData?.current_org_id ||
                getActiveOrgIdSync();

            // Fetch organization_members for the active organization so allUsers / activeUsers are isolated per workspace
            let orgMemberUserIds = new Set<string>();
            if (sessionUser?.id) orgMemberUserIds.add(sessionUser.id);
            try {
                const { data: orgMemberRows } = await supabase
                    .from('organization_members')
                    .select('user_id')
                    .eq('org_id', resolvedOrgId)
                    .neq('status', 'REJECTED');
                if (orgMemberRows && orgMemberRows.length > 0) {
                    orgMemberRows.forEach((m: any) => {
                        if (m.user_id) orgMemberUserIds.add(m.user_id);
                    });
                }
            } catch (e) {
                console.warn('[UserSessionContext] Could not query organization_members:', e);
            }

            const userMap = new Map<string, any>();
            activeData.forEach(p => {
                const belongsToActiveOrg =
                    orgMemberUserIds.has(p.id) ||
                    p.current_org_id === resolvedOrgId ||
                    (orgMemberUserIds.size <= 1 && resolvedOrgId === PRIMARY_DEFAULT_ORG_ID);
                if (belongsToActiveOrg) {
                    userMap.set(p.id, p);
                }
            });
            if (currentData) userMap.set(currentData.id, currentData);

            const mergedData = Array.from(userMap.values());
            const mappedUsers = mergedData.map(mapProfileToUser);
            
            setAllUsers(mappedUsers);
            
            const current = mappedUsers.find(u => u.id === sessionUser.id);
            if (current) {
                setCurrentUserProfile(current);
                
                // Auto-sync app version to database if different
                if (current.appVersion !== __APP_VERSION__) {
                    supabase.from('profiles')
                        .update({ app_version: __APP_VERSION__ })
                        .eq('id', sessionUser.id)
                        .then(({ error }) => {
                            if (error) {
                                console.error('Failed to auto-update app version:', error);
                            } else {
                                console.log(`App version auto-synced to: ${__APP_VERSION__}`);
                                setCurrentUserProfile(prev => prev ? { ...prev, appVersion: __APP_VERSION__ } : null);
                                setAllUsers(prev => prev.map(u => u.id === sessionUser.id ? { ...u, appVersion: __APP_VERSION__ } : u));
                            }
                        });
                }
                
                // 2. Fetch attendance and leaves scoped strictly to resolvedOrgId
                const isAdmin = current.role === 'ADMIN';
                
                let attendanceQuery = supabase
                    .from('attendance_logs')
                    .select('*')
                    .eq('org_id', resolvedOrgId)
                    .gte('date', thirtyDaysAgo);
                let leavesQuery = supabase
                    .from('leave_requests')
                    .select('*')
                    .eq('org_id', resolvedOrgId)
                    .gte('end_date', sixtyDaysAgo);
                let otQuery = supabase
                    .from('ot_requests')
                    .select('*')
                    .eq('org_id', resolvedOrgId)
                    .gte('date', sixtyDaysAgo);

                if (!isAdmin) {
                    attendanceQuery = attendanceQuery.eq('user_id', sessionUser.id);
                    leavesQuery = leavesQuery.eq('user_id', sessionUser.id);
                    otQuery = otQuery.eq('user_id', sessionUser.id);
                }

                const [attendanceRes, leavesRes, otRes] = await Promise.all([
                    attendanceQuery,
                    leavesQuery,
                    Promise.resolve(otQuery).catch(err => {
                        console.warn("ot_requests table might not exist yet:", err);
                        return { data: [] } as any;
                    })
                ]);

                setAttendanceLogs(attendanceRes.data ? attendanceRes.data.map(mapAttendanceLog) : []);
                setLeaveRequests(leavesRes.data ? leavesRes.data.filter((r: any) => r.type !== 'OVERTIME').map(mapLeaveRequest) : []);
                setOtRequests(otRes.data ? otRes.data.map(mapOtRequest) : []);
            }

        } catch (error) {
            console.error("Error fetching initial user session data:", error);
        } finally {
            setIsReady(true);
        }
    }, [sessionUser?.id, showToast]);

    useEffect(() => {
        fetchInitialData();
    }, [fetchInitialData]);

    // --- REALTIME SUBSCRIPTIONS ---
    useEffect(() => {
        if (!sessionUser?.id || !currentUserProfile) return;

        const isAdmin = currentUserProfile.role === 'ADMIN';
        let isInitialSubscription = true;

        const attendanceFilter = { event: '*', schema: 'public', table: 'attendance_logs' } as const;

        const leaveFilter = { event: '*', schema: 'public', table: 'leave_requests' } as const;

        const otFilter = { event: '*', schema: 'public', table: 'ot_requests' } as const;

        // Single Channel for all user session updates
        const channel = supabase.channel(`user-session-hub-${sessionUser.id}`)
            // 1. Profiles (Handles both currentUser and allUsers)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (payload) => {
                if (payload.eventType === 'INSERT') {
                    const newUser = mapProfileToUser(payload.new);
                    setAllUsers(prev => {
                        if (prev.some(u => u.id === newUser.id)) return prev;
                        return [...prev, newUser];
                    });
                    showToast(`มีสมาชิกใหม่สมัครเข้ามา: ${newUser.name}`, 'info');
                } 
                else if (payload.eventType === 'UPDATE') {
                    const updates = mapDBToUserUpdates(payload.new);
                    setAllUsers(prev => prev.map(u => u.id === payload.new.id ? { ...u, ...updates } : u));
                    
                    if (payload.new.id === sessionUser.id) {
                        setCurrentUserProfile(prev => prev ? { ...prev, ...updates } : null);
                    }
                } 
                else if (payload.eventType === 'DELETE') {
                    setAllUsers(prev => prev.filter(u => u.id !== payload.old.id));
                }
            })
            // 2. Attendance Logs (Scope based on Role)
            .on('postgres_changes', attendanceFilter, (payload) => {
                if (payload.eventType === 'INSERT') {
                    if (!isAdmin && payload.new.user_id !== sessionUser.id) return;
                    setAttendanceLogs(prev => {
                        if (prev.some(log => log.id === payload.new.id)) return prev;
                        return [...prev, mapAttendanceLog(payload.new)];
                    });
                } else if (payload.eventType === 'UPDATE') {
                    setAttendanceLogs(prev => {
                        if (!isAdmin && payload.new.user_id !== sessionUser.id) {
                            return prev.filter(log => log.id !== payload.new.id);
                        }
                        return prev.map(log => log.id === payload.new.id ? mapAttendanceLog(payload.new) : log);
                    });
                } else if (payload.eventType === 'DELETE') {
                    setAttendanceLogs(prev => prev.filter(log => log.id !== payload.old.id));
                }
            })
            // 3. Leave Requests (Scope based on Role)
            .on('postgres_changes', leaveFilter, (payload) => {
                if (payload.eventType === 'INSERT') {
                    if (!isAdmin && payload.new.user_id !== sessionUser.id) return;
                    setLeaveRequests(prev => {
                        if (prev.some(req => req.id === payload.new.id)) return prev;
                        return [mapLeaveRequest(payload.new), ...prev];
                    });
                } else if (payload.eventType === 'UPDATE') {
                    setLeaveRequests(prev => {
                        if (!isAdmin && payload.new.user_id !== sessionUser.id) {
                            return prev.filter(req => req.id !== payload.new.id);
                        }
                        return prev.map(req => req.id === payload.new.id ? mapLeaveRequest(payload.new) : req);
                    });
                } else if (payload.eventType === 'DELETE') {
                    setLeaveRequests(prev => prev.filter(req => req.id !== payload.old.id));
                }
            })
            // 4. Overtime Requests (Scope based on Role)
            .on('postgres_changes', otFilter, (payload) => {
                if (payload.eventType === 'INSERT') {
                    if (!isAdmin && payload.new.user_id !== sessionUser.id) return;
                    setOtRequests(prev => {
                        if (prev.some(req => req.id === payload.new.id)) return prev;
                        return [mapOtRequest(payload.new), ...prev];
                    });
                } else if (payload.eventType === 'UPDATE') {
                    setOtRequests(prev => {
                        if (!isAdmin && payload.new.user_id !== sessionUser.id) {
                            return prev.filter(req => req.id !== payload.new.id);
                        }
                        return prev.map(req => req.id === payload.new.id ? mapOtRequest(payload.new) : req);
                    });
                } else if (payload.eventType === 'DELETE') {
                    setOtRequests(prev => prev.filter(req => req.id !== payload.old.id));
                }
            });

        channel.subscribe((status) => {
            if (status === 'SUBSCRIBED') {
                if (isInitialSubscription) {
                    isInitialSubscription = false;
                    // Initial fetch already handled by useEffect mount
                } else {
                    // Re-sync on reconnect to ensure data integrity
                    console.log('🔄 UserSession: Re-syncing on reconnect...');
                    fetchInitialData();
                }
            }
        });

        return () => {
            supabase.removeChannel(channel);
        };
    }, [sessionUser?.id, currentUserProfile?.role, isReady, fetchInitialData, showToast]);

    // --- AUTH ACTIONS (From useAuth) ---
    const fetchProfile = async () => {
        if (!sessionUser?.id) return currentUserProfile;
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', sessionUser.id)
                .maybeSingle();
            
            if (error) throw error;
            if (data) {
                const updatedUser = mapProfileToUser(data);
                setCurrentUserProfile(updatedUser);
                setAllUsers(prev => prev.map(u => u.id === sessionUser.id ? updatedUser : u));
                return updatedUser;
            }
        } catch (err) {
            console.error('Error in fetchProfile:', err);
        }
        return currentUserProfile;
    };

    const updateProfile = async (updates: Partial<User>, avatarFile?: File) => {
        if (!currentUserProfile) return false;
        try {
            const payload: any = {};
            if (updates.name !== undefined) payload.full_name = updates.name;
            if (updates.position !== undefined) payload.position = updates.position;
            if (updates.bio !== undefined) payload.bio = updates.bio; 
            if (updates.feeling !== undefined) payload.feeling = updates.feeling; 
            if (updates.phoneNumber !== undefined) payload.phone_number = updates.phoneNumber;
            if (updates.workStatus !== undefined) payload.work_status = updates.workStatus;
            if (updates.leaveStartDate !== undefined) payload.leave_start_date = updates.leaveStartDate ? updates.leaveStartDate.toISOString() : null;
            if (updates.leaveEndDate !== undefined) payload.leave_end_date = updates.leaveEndDate ? updates.leaveEndDate.toISOString() : null;
            if (updates.lineUserId !== undefined) payload.line_user_id = updates.lineUserId;
            if (updates.equippedFrameId !== undefined) payload.equipped_frame_id = updates.equippedFrameId;
            if (updates.ownedFrameIds !== undefined) payload.owned_frame_ids = updates.ownedFrameIds;
            if (updates.equippedBgId !== undefined) payload.equipped_bg_id = updates.equippedBgId;
            if (updates.ownedBgIds !== undefined) payload.owned_bg_ids = updates.ownedBgIds;
            if (updates.waveBgEnabled !== undefined) payload.wave_bg_enabled = updates.waveBgEnabled;
            if (updates.ultimateWorkroomEnabled !== undefined) payload.ultimate_workroom_enabled = updates.ultimateWorkroomEnabled;
            if (updates.emoji !== undefined) payload.emoji = updates.emoji;
            if (updates.companyId !== undefined) payload.company_id = updates.companyId;
            if (updates.acceptedTermsVersion !== undefined) payload.accepted_terms_version = updates.acceptedTermsVersion;
            if (updates.acceptedTermsAt !== undefined) payload.accepted_terms_at = updates.acceptedTermsAt ? updates.acceptedTermsAt.toISOString() : null;
            if (updates.settings !== undefined) payload.settings = updates.settings;

            if (updates.email !== undefined) {
                const cleanNewEmail = updates.email.trim().toLowerCase();
                const currentCleanEmail = (currentUserProfile.email || '').trim().toLowerCase();
                
                const isMockNewEmail = cleanNewEmail.endsWith('@juijui.local') || cleanNewEmail.endsWith('@juijui-app.com');
                const isMockCurrentEmail = currentCleanEmail.endsWith('@juijui.local') || currentCleanEmail.endsWith('@juijui-app.com') || !currentCleanEmail;

                if (cleanNewEmail && cleanNewEmail !== currentCleanEmail && !isMockNewEmail) {
                    if (isMockCurrentEmail) {
                        // Use our backend admin-bypass route because changing from a mock local email domain
                        // triggers GoTrue/SMTP "Secure email change" verification errors for the non-existent domain.
                        const sessionData = await supabase.auth.getSession();
                        const token = sessionData.data.session?.access_token;
                        if (!token) throw new Error('ไม่พบข้อมูลเซสชันการเข้าสู่ระบบ กรุณาลองใหม่อีกครั้ง');

                        const res = await fetch('/api/auth/update-email', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'Authorization': `Bearer ${token}`
                            },
                            body: JSON.stringify({ email: cleanNewEmail })
                        });

                        if (!res.ok) {
                            const errData = await res.json().catch(() => ({}));
                            throw new Error(errData.error || 'ไม่สามารถอัปเดตอีเมลผ่านระบบหลังบ้านได้');
                        }
                    } else {
                        // Regular flow for normal email addresses
                        const { error: authError } = await supabase.auth.updateUser({ email: cleanNewEmail });
                        if (authError) throw authError;
                    }
                    payload.email = cleanNewEmail;
                }
            }

            if (avatarFile) {
                const fileExt = avatarFile.name.split('.').pop();
                const fileName = `${currentUserProfile.id}-${Date.now()}.${fileExt}`;
                const { error: uploadError } = await supabase.storage.from('avatars').upload(fileName, avatarFile, { upsert: true });
                if (uploadError) throw uploadError;
                const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(fileName);
                payload.avatar_url = urlData.publicUrl;
            }

            const { error } = await supabase.from('profiles').update(payload).eq('id', currentUserProfile.id);
            if (error) throw error;
            
            // Optimistic update
            setCurrentUserProfile(prev => prev ? ({ ...prev, ...updates, email: payload.email || prev.email, avatarUrl: payload.avatar_url || prev.avatarUrl }) : null);
            return true;
        } catch (err: any) {
            console.error('Update profile failed:', err);
            showAlert('เกิดข้อผิดพลาด: ' + err.message);
            return false;
        }
    };

    // --- DATA ACTIONS ---
    const refreshAttendance = async () => {
        if (!sessionUser?.id || !currentUserProfile) return;
        try {
            const today = new Date();
            const thirtyDaysAgo = format(subDays(today, 30), 'yyyy-MM-dd');
            const isAdmin = currentUserProfile.role === 'ADMIN';
            const activeOrgId = getActiveOrgIdSync();

            let query = supabase
                .from('attendance_logs')
                .select('*')
                .eq('org_id', activeOrgId)
                .gte('date', thirtyDaysAgo);
            if (!isAdmin) query = query.eq('user_id', sessionUser.id);

            const { data, error } = await query;
            if (error) throw error;
            if (data) setAttendanceLogs(data.map(mapAttendanceLog));
        } catch (error) {
            console.error("Error refreshing attendance:", error);
        }
    };

    const refreshLeaves = async () => {
        if (!sessionUser?.id || !currentUserProfile) return;
        try {
            const today = new Date();
            const sixtyDaysAgo = format(subDays(today, 60), 'yyyy-MM-dd');
            const isAdmin = currentUserProfile.role === 'ADMIN';
            const activeOrgId = getActiveOrgIdSync();

            let query = supabase
                .from('leave_requests')
                .select('*')
                .eq('org_id', activeOrgId)
                .gte('end_date', sixtyDaysAgo);
            if (!isAdmin) query = query.eq('user_id', sessionUser.id);

            const { data, error } = await query;
            if (error) throw error;
            if (data) setLeaveRequests(data.filter((r: any) => r.type !== 'OVERTIME').map(mapLeaveRequest));
        } catch (error) {
            console.error("Error refreshing leaves:", error);
        }
    };

    const refreshOTRequests = async () => {
        if (!sessionUser?.id || !currentUserProfile) return;
        try {
            const today = new Date();
            const sixtyDaysAgo = format(subDays(today, 60), 'yyyy-MM-dd');
            const isAdmin = currentUserProfile.role === 'ADMIN';
            const activeOrgId = getActiveOrgIdSync();

            let query = supabase
                .from('ot_requests')
                .select('*')
                .eq('org_id', activeOrgId)
                .gte('date', sixtyDaysAgo);
            if (!isAdmin) query = query.eq('user_id', sessionUser.id);

            const { data, error } = await Promise.resolve(query).catch(err => {
                console.warn("ot_requests table might not exist:", err);
                return { data: null, error: null } as any;
            });
            if (error) throw error;
            if (data) setOtRequests(data.map(mapOtRequest));
        } catch (error) {
            console.error("Error refreshing OT requests:", error);
        }
    };

    // --- TEAM ACTIONS (From useTeam) ---
    const fetchTeamMembers = async () => {
        try {
            const activeOrgId = getActiveOrgIdSync();
            const [profilesRes, orgMembersRes] = await Promise.all([
                supabase.from('profiles').select('*').order('full_name', { ascending: true }),
                supabase.from('organization_members').select('user_id').eq('org_id', activeOrgId).neq('status', 'REJECTED')
            ]);
                
            if (profilesRes.error) throw profilesRes.error;
            if (profilesRes.data) {
                const memberIds = new Set<string>((orgMembersRes.data || []).map((m: any) => m.user_id).filter(Boolean));
                if (sessionUser?.id) memberIds.add(sessionUser.id);
                const filtered = profilesRes.data.filter(
                    (p: any) =>
                        memberIds.has(p.id) ||
                        p.current_org_id === activeOrgId ||
                        (memberIds.size <= 1 && activeOrgId === PRIMARY_DEFAULT_ORG_ID)
                );
                const mapped = filtered.map(mapProfileToUser);
                setAllUsers(mapped);
            }
        } catch (err: any) {
            console.error('Error fetching all team members:', err);
        }
    };

    const approveMember = async (userId: string) => {
        try {
            const now = new Date();
            const existingUser = allUsers.find(u => u.id === userId);
            const shouldRefreshStartDate =
                !existingUser?.isApproved &&
                (!existingUser?.startDate || new Date(existingUser.startDate) < now);

            const updates: Record<string, any> = { is_approved: true };
            if (shouldRefreshStartDate) {
                updates.start_date = now.toISOString();
            }

            const { error } = await supabase.from('profiles').update(updates).eq('id', userId);
            if (error) throw error;
            setAllUsers(prev =>
                prev.map(u =>
                    u.id === userId
                        ? { ...u, isApproved: true, ...(shouldRefreshStartDate ? { startDate: now } : {}) }
                        : u
                )
            );
            showToast('อนุมัติสมาชิกเรียบร้อย! 🎉', 'success');
        } catch (err: any) {
            showToast('อนุมัติไม่สำเร็จ: ' + err.message, 'error');
        }
    };

    const removeMember = async (userId: string) => {
        const confirmed = await showConfirm('แน่ใจนะครับว่าจะลบสมาชิกคนนี้?', 'ลบสมาชิกออกจากทีม');
        if(!confirmed) return;
        try {
            const { error } = await supabase.from('profiles').delete().eq('id', userId);
            if (error) throw error;
            setAllUsers(prev => prev.filter(u => u.id !== userId));
            showToast('ลบสมาชิกออกจากทีมแล้ว', 'warning');
        } catch (err: any) {
            showToast('ลบไม่สำเร็จ: ' + err.message, 'error');
        }
    };

    const toggleUserStatus = async (userId: string, currentStatus: boolean) => {
        try {
            const newStatus = !currentStatus;
            const { error } = await supabase.from('profiles').update({ is_active: newStatus }).eq('id', userId);
            if (error) throw error;
            setAllUsers(prev => prev.map(u => u.id === userId ? { ...u, isActive: newStatus } : u));
            showToast(newStatus ? 'เปิดใช้งาน User แล้ว ✅' : 'พักงาน User ชั่วคราว 💤', 'info');
        } catch (err: any) {
            showToast('อัปเดตสถานะไม่สำเร็จ: ' + err.message, 'error');
        }
    };

    const updateMember = async (userId: string, updates: any) => {
        try {
            const payload: any = {};
            if (updates.name) payload.full_name = updates.name;
            if (updates.position !== undefined) payload.position = updates.position;
            if (updates.role) payload.role = updates.role;
            if (updates.companyId !== undefined) payload.company_id = updates.companyId;
            if (updates.employmentType !== undefined) payload.employment_type = updates.employmentType;
            if (updates.workDays) payload.work_days = updates.workDays;
            if (updates.baseSalary !== undefined) payload.base_salary = updates.baseSalary;
            if (updates.bankAccount !== undefined) payload.bank_account = updates.bankAccount;
            if (updates.bankName !== undefined) payload.bank_name = updates.bankName;
            if (updates.ssoIncluded !== undefined) payload.sso_included = updates.ssoIncluded;
            if (updates.taxType !== undefined) payload.tax_type = updates.taxType;

            const { error } = await supabase.from('profiles').update(payload).eq('id', userId);
            if (error) throw error;
            
            setAllUsers(prev => prev.map(u => u.id === userId ? { ...u, ...updates } : u));
            showToast('อัปเดตข้อมูลสมาชิกสำเร็จ ✨', 'success');
            return true;
        } catch (err: any) {
            showToast('อัปเดตล้มเหลว: ' + err.message, 'error');
            return false;
        }
    };

    const adjustStatsLocally = (userId: string, adjustments: { hp?: number, xp?: number, points?: number }) => {
        setAllUsers(prev => prev.map(u => {
            if (u.id === userId) {
                const newHp = adjustments.hp !== undefined ? Math.min(u.maxHp, Math.max(0, u.hp + adjustments.hp)) : u.hp;
                const newXp = adjustments.xp !== undefined ? Math.max(0, u.xp + adjustments.xp) : u.xp;
                const newPoints = adjustments.points !== undefined ? Math.max(0, u.availablePoints + adjustments.points) : u.availablePoints;
                
                // Recalculate level optimistically
                const newLevel = calculateLevel(newXp);
                
                return { ...u, hp: newHp, xp: newXp, availablePoints: newPoints, level: newLevel };
            }
            return u;
        }));
    };

    // Refresh data on day change (Optimized)
    useEffect(() => {
        const checkDayChange = () => {
            const now = new Date();
            const todayStr = format(now, 'yyyy-MM-dd');
            const lastChecked = localStorage.getItem('last_attendance_check_date');
            
            if (lastChecked && lastChecked !== todayStr) {
                console.log('Day changed, refreshing attendance data...');
                fetchInitialData();
            }
            localStorage.setItem('last_attendance_check_date', todayStr);
            return todayStr;
        };

        // 1. Initial check
        checkDayChange();

        // 2. Schedule next check at exactly midnight
        let timeoutId: NodeJS.Timeout;
        const scheduleMidnightCheck = () => {
            const now = new Date();
            const midnight = new Date(now);
            midnight.setHours(24, 0, 1, 0); // Tomorrow at 00:00:01
            const msUntilMidnight = midnight.getTime() - now.getTime();
            
            timeoutId = setTimeout(() => {
                checkDayChange();
                scheduleMidnightCheck(); // Reschedule for next day
            }, msUntilMidnight);
        };
        scheduleMidnightCheck();

        // 3. Check when user returns to the tab (covers sleep/wake)
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                checkDayChange();
            }
        };
        const handleWorkspaceSwitch = () => {
            setAttendanceLogs([]);
            setLeaveRequests([]);
            setOtRequests([]);
            fetchInitialData();
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('org-workspace-switched', handleWorkspaceSwitch);
        window.addEventListener('demo-sandbox-toggled', handleWorkspaceSwitch);

        return () => {
            clearTimeout(timeoutId);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('org-workspace-switched', handleWorkspaceSwitch);
            window.removeEventListener('demo-sandbox-toggled', handleWorkspaceSwitch);
        };
    }, [fetchInitialData]);

    const value = React.useMemo(() => ({
        isReady,
        currentUserProfile,
        allUsers,
        activeUsers,
        attendanceLogs,
        leaveRequests,
        otRequests,
        fetchProfile,
        updateProfile,
        refreshAttendance,
        refreshLeaves,
        refreshOTRequests,
        fetchTeamMembers,
        fetchMissingProfiles,
        approveMember,
        removeMember,
        toggleUserStatus,
        updateMember,
        adjustStatsLocally,
        setAllUsers
    }), [
        isReady, currentUserProfile, allUsers, attendanceLogs, leaveRequests, otRequests,
        fetchProfile, updateProfile, fetchTeamMembers, fetchMissingProfiles, approveMember,
        removeMember, toggleUserStatus, updateMember, adjustStatsLocally
    ]);

    return (
        <UserSessionContext.Provider value={value}>
            {children}
        </UserSessionContext.Provider>
    );
};

export const useUserSession = () => {
    const context = useContext(UserSessionContext);
    if (context === undefined) {
        throw new Error('useUserSession must be used within a UserSessionProvider');
    }
    return context;
};
