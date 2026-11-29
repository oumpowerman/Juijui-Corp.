import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { User } from '../types';
import startOfWeek from 'date-fns/startOfWeek';
import endOfWeek from 'date-fns/endOfWeek';
import startOfMonth from 'date-fns/startOfMonth';
import endOfMonth from 'date-fns/endOfMonth';
import { getActiveOrgIdSync, getOrgChannelName } from '../lib/tenantStorage';

export type TimeRange = 'WEEKLY' | 'MONTHLY' | 'ALL_TIME';

export type BadgeType = 'FIRE' | 'SHIELD' | 'SLEEPY' | 'RISK';

export interface LeaderboardEntry {
    user: User;
    rank: number;
    score: number;       
    missions: number;    
    penalties: number;   
    diffFromTop: number;
    diffFromNext: number;
    nextRankUser?: User; // Who is directly above me?
    badges: BadgeType[]; // Fun badges
}

export const useLeaderboard = (users: User[], currentUser: User) => {
    const [activeOrgId, setActiveOrgId] = useState<string>(() => getActiveOrgIdSync());
    const [timeRange, setTimeRangeState] = useState<TimeRange>('WEEKLY');
    const [rankings, setRankings] = useState<LeaderboardEntry[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const cacheRef = useRef<Partial<Record<TimeRange, LeaderboardEntry[]>>>({});
    const hasLoadedOnceRef = useRef(false);

    useEffect(() => {
        const handleWorkspaceSwitch = (e: Event) => {
            const customEvent = e as CustomEvent<{ orgId?: string }>;
            const nextOrgId = customEvent.detail?.orgId || getActiveOrgIdSync();
            cacheRef.current = {};
            hasLoadedOnceRef.current = false;
            setRankings([]);
            setActiveOrgId(nextOrgId);
        };
        window.addEventListener('org-workspace-switched', handleWorkspaceSwitch);
        return () => window.removeEventListener('org-workspace-switched', handleWorkspaceSwitch);
    }, []);

    const computeAllTimeEntries = useCallback((userList: User[]): LeaderboardEntry[] => {
        const allTimeSorted = [...userList].filter(u => u.isActive).sort((a, b) => b.xp - a.xp);
        return allTimeSorted.map((u, index) => {
            const badges: BadgeType[] = [];
            if (u.level >= 5) badges.push('FIRE');

            return {
                user: u,
                rank: index + 1,
                score: u.xp,
                missions: 0,
                penalties: 0,
                diffFromTop: allTimeSorted[0] ? allTimeSorted[0].xp - u.xp : 0,
                diffFromNext: index > 0 ? allTimeSorted[index - 1].xp - u.xp : 0,
                nextRankUser: index > 0 ? allTimeSorted[index - 1] : undefined,
                badges,
            };
        });
    }, []);

    const setTimeRange = useCallback((nextRange: TimeRange) => {
        setTimeRangeState(nextRange);
        if (nextRange === 'ALL_TIME' && users.length > 0) {
            const allTimeEntries = computeAllTimeEntries(users);
            cacheRef.current.ALL_TIME = allTimeEntries;
            setRankings(allTimeEntries);
            setIsLoading(false);
        } else if (cacheRef.current[nextRange]) {
            setRankings(cacheRef.current[nextRange]!);
            setIsLoading(false);
        }
    }, [users, computeAllTimeEntries]);

    const fetchStats = useCallback(async (isBackground = false) => {
        if (users.length === 0) return;

        // แสดง Loading เฉพาะตอนเปิดครั้งแรกที่ยังไม่มีข้อมูลเลยเท่านั้น
        if (!hasLoadedOnceRef.current && !isBackground) {
            setIsLoading(true);
        }

        try {
            // For ALL_TIME, we don't need to fetch logs, we use the 'users' prop directly
            if (timeRange === 'ALL_TIME') {
                const allTimeEntries = computeAllTimeEntries(users);
                cacheRef.current.ALL_TIME = allTimeEntries;
                setRankings(allTimeEntries);
                hasLoadedOnceRef.current = true;
                setIsLoading(false);
                return;
            }

            const currentOrgId = activeOrgId || getActiveOrgIdSync();
            let query = supabase
                .from('game_logs')
                .select('user_id, action_type, xp_change, created_at')
                .eq('org_id', currentOrgId);

            // Date Filtering
            const now = new Date();
            let start: Date | null = null;
            let end: Date | null = null;

            if (timeRange === 'WEEKLY') {
                start = startOfWeek(now, { weekStartsOn: 1 }); // Monday
                end = endOfWeek(now, { weekStartsOn: 1 });
            } else if (timeRange === 'MONTHLY') {
                start = startOfMonth(now);
                end = endOfMonth(now);
            }

            if (start && end) {
                query = query.gte('created_at', start.toISOString()).lte('created_at', end.toISOString());
            }

            const { data: logs, error } = await query;
            if (error) throw error;

            // Aggregation
            const statsMap = new Map<string, { xp: number, missions: number, penalties: number }>();
            
            // Initialize all active users with 0
            users.filter(u => u.isActive).forEach(u => {
                statsMap.set(u.id, { xp: 0, missions: 0, penalties: 0 });
            });

            if (logs) {
                logs.forEach((log: any) => {
                    const current = statsMap.get(log.user_id);
                    if (current) {
                        // XP Sum (Only count positive gain for Score)
                        if (log.xp_change > 0) current.xp += log.xp_change;
                        
                        // Missions Count (Completion)
                        if (['TASK_COMPLETE', 'DUTY_COMPLETE'].includes(log.action_type)) {
                            current.missions += 1;
                        }

                        // Penalty Count (Late/Missed)
                        if (['TASK_LATE', 'DUTY_MISSED', 'ATTENDANCE_ABSENT', 'ATTENDANCE_LATE'].includes(log.action_type)) {
                            current.penalties += 1;
                        }
                    }
                });
            }

            // Convert to Array & Sort
            const sorted = Array.from(statsMap.entries())
                .map(([userId, stat]) => {
                    const user = users.find(u => u.id === userId);
                    return user ? { user, ...stat } : null;
                })
                .filter(Boolean) as { user: User, xp: number, missions: number, penalties: number }[];

            // Sort by XP Desc
            sorted.sort((a, b) => b.xp - a.xp);

            // Calculate Thresholds for Badges (Dynamic relative to group)
            const maxMissions = Math.max(...sorted.map(s => s.missions), 1);

            // Map to LeaderboardEntry
            const entries: LeaderboardEntry[] = sorted.map((item, index) => {
                const prevScore = index > 0 ? sorted[index - 1].xp : item.xp;
                const topScore = sorted[0].xp;
                const nextRankUser = index > 0 ? sorted[index - 1].user : undefined;

                // --- BADGE LOGIC ---
                const badges: BadgeType[] = [];
                
                // 1. On Fire: High mission count (Top tier activity)
                if (item.missions > 0 && item.missions >= maxMissions * 0.8) {
                    badges.push('FIRE');
                }
                
                // 2. Iron Shield: Active but ZERO penalties
                if (item.missions >= 3 && item.penalties === 0) {
                    badges.push('SHIELD');
                }

                // 3. Risk Taker: High penalties
                if (item.penalties >= 3) {
                    badges.push('RISK');
                }

                // 4. Sleepy: No activity
                if (item.missions === 0 && item.xp === 0) {
                    badges.push('SLEEPY');
                }

                return {
                    user: item.user,
                    rank: index + 1,
                    score: item.xp,
                    missions: item.missions,
                    penalties: item.penalties,
                    diffFromTop: topScore - item.xp,
                    diffFromNext: prevScore - item.xp,
                    nextRankUser: nextRankUser,
                    badges: badges
                };
            });

            const prevCached = cacheRef.current[timeRange];
            const isSameAsCache =
                prevCached &&
                prevCached.length === entries.length &&
                prevCached.every(
                    (p, idx) =>
                        p.user.id === entries[idx].user.id &&
                        p.score === entries[idx].score &&
                        p.missions === entries[idx].missions &&
                        p.penalties === entries[idx].penalties
                );

            cacheRef.current[timeRange] = entries;
            hasLoadedOnceRef.current = true;
            if (!isSameAsCache) {
                setRankings(entries);
            }

        } catch (err) {
            console.error("Leaderboard error", err);
        } finally {
            setIsLoading(false);
        }
    }, [users, timeRange, activeOrgId, computeAllTimeEntries]);

    // Initial fetch and re-fetch when timeRange changes
    useEffect(() => {
        fetchStats(hasLoadedOnceRef.current);
    }, [timeRange, users, activeOrgId, fetchStats]);

    // Dedicated Org-Scoped Real-time subscription for game_logs with 1.5s debounce
    useEffect(() => {
        let debounceTimer: ReturnType<typeof setTimeout> | null = null;
        const channel = supabase
            .channel(getOrgChannelName('leaderboard-logs', activeOrgId))
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'game_logs' },
                () => {
                    // Only re-fetch if we are in a time-ranged view
                    if (timeRange !== 'ALL_TIME') {
                        if (debounceTimer) clearTimeout(debounceTimer);
                        debounceTimer = setTimeout(() => {
                            debounceTimer = null;
                            fetchStats(true); // Background update
                        }, 1500);
                    }
                }
            )
            .subscribe();

        return () => {
            if (debounceTimer) clearTimeout(debounceTimer);
            supabase.removeChannel(channel);
        };
    }, [timeRange, activeOrgId, fetchStats]); 

    // Find current user stats
    const myStats = useMemo(() => rankings.find(r => r.user.id === currentUser.id), [rankings, currentUser]);
    const topThree = useMemo(() => rankings.slice(0, 3), [rankings]);
    const restList = useMemo(() => rankings.slice(3), [rankings]);

    return {
        rankings,
        topThree,
        restList,
        myStats,
        timeRange,
        setTimeRange,
        isLoading
    };
};
