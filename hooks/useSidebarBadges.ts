import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { User } from '../types';
import { format } from 'date-fns';
import { getActiveOrgIdSync, getOrgChannelName } from '../lib/tenantStorage';

export interface SidebarBadges {
    qualityGate: number;
    feedback: number;
    memberApproval: number;
    myDuty: number;
    attendanceApproval: number;
    financeTrip: number;
}

export const useSidebarBadges = (currentUser: User) => {
    const [badges, setBadges] = useState<SidebarBadges>({
        qualityGate: 0,
        feedback: 0,
        memberApproval: 0,
        myDuty: 0,
        attendanceApproval: 0,
        financeTrip: 0
    });
    const [activeOrgId, setActiveOrgId] = useState<string>(() => getActiveOrgIdSync());

    const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isFetchingRef = useRef(false);

    useEffect(() => {
        const handleWorkspaceSwitch = (e: Event) => {
            const customEvent = e as CustomEvent<{ orgId?: string }>;
            const nextOrgId = customEvent.detail?.orgId || getActiveOrgIdSync();
            setActiveOrgId(nextOrgId);
        };
        window.addEventListener('org-workspace-switched', handleWorkspaceSwitch);
        return () => window.removeEventListener('org-workspace-switched', handleWorkspaceSwitch);
    }, []);

    const fetchBadges = useCallback(async () => {
        if (!currentUser?.id || isFetchingRef.current) return;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

        isFetchingRef.current = true;
        const isAdmin = currentUser.role === 'ADMIN';
        const todayStr = format(new Date(), 'yyyy-MM-dd');
        const currentOrgId = activeOrgId || getActiveOrgIdSync();

        try {
            // 1. Quality Gate Logic (Pending Reviews scoped by org_id)
            const qgPromise = (async () => {
                if (isAdmin) {
                    const { count } = await supabase
                        .from('task_reviews')
                        .select('id', { count: 'exact', head: true })
                        .eq('org_id', currentOrgId)
                        .eq('status', 'PENDING');
                    return count || 0;
                } else {
                    const { data: qgData } = await supabase
                        .from('task_reviews')
                        .select('id, task:tasks(assignee_ids), content:contents(assignee_ids, idea_owner_ids, editor_ids)')
                        .eq('org_id', currentOrgId)
                        .eq('status', 'PENDING')
                        .limit(200);
                    if (!qgData) return 0;
                    return qgData.filter((r: any) => {
                        const t = r.task;
                        const c = r.content;
                        return (t?.assignee_ids || []).includes(currentUser.id) ||
                               (c?.assignee_ids || []).includes(currentUser.id) ||
                               (c?.idea_owner_ids || []).includes(currentUser.id) ||
                               (c?.editor_ids || []).includes(currentUser.id);
                    }).length;
                }
            })();

            // 2. Feedback Logic (Admin Only, scoped by org_id)
            const fbPromise = isAdmin
                ? supabase
                    .from('feedbacks')
                    .select('id', { count: 'exact', head: true })
                    .eq('org_id', currentOrgId)
                    .eq('status', 'PENDING')
                    .then(({ count }) => count || 0)
                : Promise.resolve(0);

            // 3. Member Approval (Admin Only)
            const maPromise = isAdmin
                ? supabase
                    .from('profiles')
                    .select('id', { count: 'exact', head: true })
                    .eq('is_approved', false)
                    .then(({ count }) => count || 0)
                : Promise.resolve(0);

            // 4. My Duty (Personal, scoped by org_id)
            const dutyPromise = supabase
                .from('duties')
                .select('id', { count: 'exact', head: true })
                .eq('org_id', currentOrgId)
                .eq('assignee_id', currentUser.id)
                .eq('date', todayStr)
                .eq('is_done', false)
                .then(({ count }) => count || 0);

            // 5. Attendance Approval (Admin Only, scoped by org_id)
            const leavePromise = isAdmin
                ? supabase
                    .from('leave_requests')
                    .select('id', { count: 'exact', head: true })
                    .eq('org_id', currentOrgId)
                    .eq('status', 'PENDING')
                    .then(({ count }) => count || 0)
                : Promise.resolve(0);

            // 6. Finance Trip Detection (Admin Only, scoped by org_id)
            const tripPromise = (async () => {
                if (!isAdmin) return 0;
                const { data: unlinkedData } = await supabase
                    .from('contents')
                    .select('shoot_date, shoot_location')
                    .eq('org_id', currentOrgId)
                    .is('shoot_trip_id', null)
                    .not('shoot_date', 'is', null)
                    .not('shoot_location', 'is', null)
                    .limit(300);

                if (!unlinkedData) return 0;
                const groups = new Set<string>();
                unlinkedData.forEach((c: any) => {
                    const date = c.shoot_date ? c.shoot_date.split('T')[0] : '';
                    const loc = c.shoot_location ? c.shoot_location.trim().toLowerCase() : '';
                    if (date && loc) {
                        groups.add(`${date}_${loc}`);
                    }
                });
                return groups.size;
            })();

            const [qgCount, fbCount, maCount, dutyCount, leaveCount, tripCount] = await Promise.all([
                qgPromise,
                fbPromise,
                maPromise,
                dutyPromise,
                leavePromise,
                tripPromise
            ]);

            setBadges({
                qualityGate: qgCount,
                feedback: fbCount,
                memberApproval: maCount,
                myDuty: dutyCount,
                attendanceApproval: leaveCount,
                financeTrip: tripCount
            });
        } catch (err) {
            console.error("Error fetching sidebar badges:", err);
        } finally {
            isFetchingRef.current = false;
        }
    }, [currentUser?.id, currentUser?.role, activeOrgId]);

    const debouncedRefresh = useCallback(() => {
        if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = setTimeout(() => {
            fetchBadges();
        }, 3500);
    }, [fetchBadges]);

    // Realtime Subscriptions scoped by organization
    useEffect(() => {
        fetchBadges();
        const isAdmin = currentUser.role === 'ADMIN';

        const channel = supabase
            .channel(getOrgChannelName(`sidebar-badges-${currentUser.id}`, activeOrgId))
            .on('postgres_changes', { event: '*', schema: 'public', table: 'task_reviews' }, debouncedRefresh)
            .on('postgres_changes', {
                event: '*',
                schema: 'public',
                table: 'duties',
                filter: `assignee_id=eq.${currentUser.id}`
            }, debouncedRefresh);

        if (isAdmin) {
            channel
                .on('postgres_changes', { event: '*', schema: 'public', table: 'feedbacks' }, debouncedRefresh)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, debouncedRefresh)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'leave_requests' }, debouncedRefresh)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'shoot_trips' }, debouncedRefresh);
        }

        channel.subscribe();

        return () => {
            if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
            supabase.removeChannel(channel);
        };
    }, [currentUser.id, currentUser.role, activeOrgId, debouncedRefresh, fetchBadges]);

    return { badges };
};
