import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { MeetingLog, MeetingCategory, MeetingType, MeetingPlatform } from '../types';
import { useToast } from './ToastContext';
import { useGlobalDialog } from './GlobalDialogContext';
import { format, isValid, startOfMonth, endOfMonth } from 'date-fns';
import { getActiveOrgIdSync, getOrgChannelName } from '../lib/tenantStorage';
import {
    detectMeetingPlatform,
    encodeOnlineMetaIntoAssets,
    extractOnlineMetaFromAssets,
    deleteGoogleCalendarEventApi
} from '../utils/googleCalendarLink';

interface MeetingContextType {
    meetings: MeetingLog[];
    historyMeetings: MeetingLog[];
    isLoading: boolean;
    isHistoryLoading: boolean;
    hasMore: boolean;
    historyHasMore: boolean;
    currentMonth: Date;
    setCurrentMonth: (date: Date) => void;
    fetchMeetingDetail: (id: string) => Promise<void>;
    loadMoreMeetings: () => Promise<void>;
    loadMoreHistory: () => Promise<void>;
    createMeeting: (title: string, date: Date, userId: string, extra?: Partial<MeetingLog>) => Promise<string | null>;
    updateMeeting: (id: string, updates: Partial<MeetingLog>) => Promise<void>;
    deleteMeeting: (id: string) => Promise<void>;
}

const MeetingContext = createContext<MeetingContextType | undefined>(undefined);

const EXTENDED_LIST_SELECT = 'id, title, date, start_time, end_time, category, attendees, attendance, tags, assets, author_id, created_at, updated_at, reference_meeting_id, meeting_type, meet_url, meet_platform, google_calendar_event_id, google_calendar_link';
const BASE_LIST_SELECT = 'id, title, date, start_time, end_time, category, attendees, attendance, tags, assets, author_id, created_at, reference_meeting_id';

export const MeetingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [meetings, setMeetings] = useState<MeetingLog[]>([]);
    const [historyMeetings, setHistoryMeetings] = useState<MeetingLog[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isHistoryLoading, setIsHistoryLoading] = useState(false);
    const [hasMore, setHasMore] = useState(false);
    const [historyHasMore, setHistoryHasMore] = useState(false);
    const [page, setPage] = useState(0);
    const [historyPage, setHistoryPage] = useState(0);
    const [currentMonth, setCurrentMonth] = useState(new Date());
    const [activeOrgId, setActiveOrgId] = useState<string>(() => getActiveOrgIdSync());
    const { showToast } = useToast();
    const { showConfirm } = useGlobalDialog();

    const PAGE_SIZE = 20;

    // Map DB to Type with Partial Support (Ensures robust CamelCase to SnakeCase mapping)
    const mapMeeting = useCallback((m: any): MeetingLog => {
        const { cleanAssets, meta } = extractOnlineMetaFromAssets(m.assets);
        const rawMeetUrl = m.meet_url || meta.meetUrl || '';
        const resolvedMeetingType: MeetingType =
            (m.meeting_type as MeetingType) ||
            meta.meetingType ||
            (rawMeetUrl ? 'ONLINE' : 'ONSITE');
        const resolvedPlatform: MeetingPlatform | undefined =
            (m.meet_platform as MeetingPlatform) ||
            meta.meetPlatform ||
            (rawMeetUrl ? detectMeetingPlatform(rawMeetUrl) : undefined);

        return {
            id: m.id,
            title: m.title,
            date: m.date ? new Date(m.date) : new Date(),
            startTime: m.start_time || '',
            endTime: m.end_time || '',
            content: m.content, // Nullable if partial
            sheets: m.sheets || [],
            decisions: m.decisions || '',
            category: (m.category as MeetingCategory) || 'GENERAL',
            attendees: m.attendees || [],
            attendance: m.attendance || {},
            tags: m.tags || [],
            agenda: m.agenda || [],
            assets: cleanAssets,
            referenceMeetingId: m.reference_meeting_id || undefined,
            meetingType: resolvedMeetingType,
            meetUrl: rawMeetUrl || undefined,
            meetPlatform: resolvedPlatform,
            googleCalendarEventId: m.google_calendar_event_id || meta.googleCalendarEventId || undefined,
            googleCalendarLink: m.google_calendar_link || meta.googleCalendarLink || undefined,
            createdAt: new Date(m.created_at),
            updatedAt: m.updated_at ? new Date(m.updated_at) : new Date(m.created_at),
            authorId: m.author_id,
            isPartial: m.content === undefined || m.content === null
        };
    }, []);

    // Fetch Metadata list for a specific month with Pagination
    const fetchMeetingsByMonth = useCallback(async (targetDate: Date, currentPage: number) => {
        if (currentPage === 0) setIsLoading(true);
        try {
            const startStr = format(startOfMonth(targetDate), 'yyyy-MM-dd');
            const endStr = format(endOfMonth(targetDate), 'yyyy-MM-dd');

            // PARTIAL FETCH: Try extended columns first, fallback to base columns if migration not applied yet
            let { data, error } = await supabase
                .from('meeting_logs')
                .select(EXTENDED_LIST_SELECT)
                .gte('date', startStr)
                .lte('date', endStr)
                .order('date', { ascending: false })
                .range(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE - 1);

            if (error) {
                const fallback = await supabase
                    .from('meeting_logs')
                    .select(BASE_LIST_SELECT)
                    .gte('date', startStr)
                    .lte('date', endStr)
                    .order('date', { ascending: false })
                    .range(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE - 1);
                if (fallback.error) throw fallback.error;
                data = fallback.data as any;
            }

            if (data) {
                const mapped = data.map(mapMeeting);
                if (currentPage === 0) {
                    setMeetings(mapped);
                } else {
                    setMeetings(prev => [...prev, ...mapped]);
                }
                setHasMore(data.length === PAGE_SIZE);
            }
        } catch (err: any) {
            console.error('Fetch meetings failed:', err);
            showToast('โหลดรายการประชุมไม่สำเร็จ', 'error');
        } finally {
            if (currentPage === 0) setIsLoading(false);
        }
    }, [mapMeeting, showToast]);

    // Load More helper for external calls
    const loadMoreMeetings = useCallback(async () => {
        const nextPage = page + 1;
        setPage(nextPage);
        await fetchMeetingsByMonth(currentMonth, nextPage);
    }, [page, currentMonth, fetchMeetingsByMonth]);

    // Fetch Global History with Pagination (Ignores month, strictly past meetings)
    const fetchHistoryMeetings = useCallback(async (currentPage: number) => {
        if (currentPage === 0) setIsHistoryLoading(true);
        try {
            const todayStr = format(new Date(), 'yyyy-MM-dd');
            
            let { data, error } = await supabase
                .from('meeting_logs')
                .select(EXTENDED_LIST_SELECT)
                .lt('date', todayStr) // Only past meetings
                .order('date', { ascending: false })
                .range(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE - 1);

            if (error) {
                const fallback = await supabase
                    .from('meeting_logs')
                    .select(BASE_LIST_SELECT)
                    .lt('date', todayStr)
                    .order('date', { ascending: false })
                    .range(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE - 1);
                if (fallback.error) throw fallback.error;
                data = fallback.data as any;
            }

            if (data) {
                const mapped = data.map(mapMeeting);
                if (currentPage === 0) {
                    setHistoryMeetings(mapped);
                } else {
                    setHistoryMeetings(prev => [...prev, ...mapped]);
                }
                setHistoryHasMore(data.length === PAGE_SIZE);
            }
        } catch (err: any) {
            console.error('Fetch history failed:', err);
        } finally {
            if (currentPage === 0) setIsHistoryLoading(false);
        }
    }, [mapMeeting]);

    const loadMoreHistory = useCallback(async () => {
        const nextPage = historyPage + 1;
        setHistoryPage(nextPage);
        await fetchHistoryMeetings(nextPage);
    }, [historyPage, fetchHistoryMeetings]);

    // Fetch Full Detail when needed (including cross-month deep-link meetings)
    const fetchMeetingDetail = useCallback(async (id: string) => {
        const existing = meetings.find(m => m.id === id);
        if (existing && !existing.isPartial) return; // Already have full data

        try {
            if (!existing) {
                const { data: fullRow, error: fullError } = await supabase
                    .from('meeting_logs')
                    .select('*')
                    .eq('id', id)
                    .maybeSingle();

                if (fullError) throw fullError;
                if (fullRow) {
                    const mappedFull: MeetingLog = {
                        ...mapMeeting(fullRow),
                        isPartial: false,
                    };
                    setMeetings(prev => (
                        prev.some(m => m.id === id)
                            ? prev.map(m => (m.id === id ? mappedFull : m))
                            : [mappedFull, ...prev]
                    ));
                }
                return;
            }

            const { data, error } = await supabase
                .from('meeting_logs')
                .select('content, sheets, decisions, agenda, assets')
                .eq('id', id)
                .maybeSingle();

            if (error) throw error;

            if (data) {
                const { cleanAssets, meta } = extractOnlineMetaFromAssets(data.assets);
                setMeetings(prev => prev.map(m => m.id === id ? { 
                    ...m, 
                    content: data.content || '',
                    sheets: data.sheets || [],
                    decisions: data.decisions || '',
                    agenda: data.agenda || [],
                    assets: cleanAssets,
                    meetingType: m.meetingType || meta.meetingType || 'ONSITE',
                    meetUrl: m.meetUrl || meta.meetUrl || undefined,
                    meetPlatform: m.meetPlatform || meta.meetPlatform || undefined,
                    googleCalendarEventId: m.googleCalendarEventId || meta.googleCalendarEventId || undefined,
                    googleCalendarLink: m.googleCalendarLink || meta.googleCalendarLink || undefined,
                    isPartial: false 
                } : m));
            }
        } catch (err) {
            console.error('Fetch meeting detail failed:', err);
        }
    }, [meetings, mapMeeting]);

    // Listen for workspace switch to clear meetings and reload for the new organization
    useEffect(() => {
        const handleWorkspaceSwitch = (e: Event) => {
            const customEvent = e as CustomEvent<{ orgId?: string }>;
            const nextOrgId = customEvent.detail?.orgId || getActiveOrgIdSync();
            setActiveOrgId(nextOrgId);
            setMeetings([]);
            setHistoryMeetings([]);
            setPage(0);
            setHistoryPage(0);
            setHasMore(true);
            setHistoryHasMore(true);
            fetchMeetingsByMonth(currentMonth, 0);
            fetchHistoryMeetings(0);
        };
        window.addEventListener('org-workspace-switched', handleWorkspaceSwitch);
        return () => window.removeEventListener('org-workspace-switched', handleWorkspaceSwitch);
    }, [currentMonth, fetchMeetingsByMonth, fetchHistoryMeetings]);

    useEffect(() => {
        setPage(0); // Reset page on month change
        fetchMeetingsByMonth(currentMonth, 0);

        // Initial history fetch
        if (historyMeetings.length === 0) {
            fetchHistoryMeetings(0);
        }
        
        // Real-time subscription (Context-based, isolated per organization)
        const channel = supabase.channel(getOrgChannelName('realtime-meetings-context', activeOrgId))
            .on('postgres_changes', { event: '*', schema: 'public', table: 'meeting_logs' }, (payload) => {
                if (payload.eventType === 'INSERT') {
                    const newMeetingDate = new Date(payload.new.date);
                    const isSameMonth = format(newMeetingDate, 'MM-yyyy') === format(currentMonth, 'MM-yyyy');
                    
                    if (isSameMonth) {
                        setMeetings(prev => {
                            if (prev.some(m => m.id === payload.new.id)) return prev;
                            return [mapMeeting(payload.new), ...prev].sort((a, b) => b.date.getTime() - a.date.getTime());
                        });
                    }
                } else if (payload.eventType === 'UPDATE') {
                    setMeetings(prev => prev.map(m => m.id === payload.new.id ? { ...m, ...mapMeeting(payload.new), isPartial: m.isPartial } : m));
                } else if (payload.eventType === 'DELETE') {
                    setMeetings(prev => prev.filter(m => m.id !== payload.old.id));
                }
            })
            .subscribe();

        return () => { supabase.removeChannel(channel); };
    }, [currentMonth, fetchMeetingsByMonth, fetchHistoryMeetings, mapMeeting, activeOrgId]);

    const createMeeting = async (title: string, date: Date, userId: string, extra?: Partial<MeetingLog>) => {
        try {
            const dateStr = format(date, 'yyyy-MM-dd');
            const encodedAssets = encodeOnlineMetaIntoAssets(extra?.assets || [], {
                meetingType: extra?.meetingType,
                meetUrl: extra?.meetUrl,
                meetPlatform: extra?.meetPlatform,
                googleCalendarEventId: extra?.googleCalendarEventId,
                googleCalendarLink: extra?.googleCalendarLink
            });

            const basePayload: any = {
                title,
                date: dateStr,
                start_time: extra?.startTime || '09:00',
                end_time: extra?.endTime || '10:00',
                content: extra?.content || '',
                decisions: extra?.decisions || '',
                author_id: userId,
                category: extra?.category || 'GENERAL',
                attendees: extra?.attendees || [],
                attendance: extra?.attendance || {},
                tags: extra?.tags || [],
                agenda: extra?.agenda || [],
                assets: encodedAssets,
                reference_meeting_id: extra?.referenceMeetingId || null
            };

            const extendedPayload: any = {
                ...basePayload,
                meeting_type: extra?.meetingType || 'ONSITE',
                meet_url: extra?.meetUrl || null,
                meet_platform: extra?.meetPlatform || (extra?.meetUrl ? detectMeetingPlatform(extra.meetUrl) : null),
                google_calendar_event_id: extra?.googleCalendarEventId || null,
                google_calendar_link: extra?.googleCalendarLink || null
            };

            let { data, error } = await supabase.from('meeting_logs').insert(extendedPayload).select().single();
            if (error) {
                const retry = await supabase.from('meeting_logs').insert(basePayload).select().single();
                if (retry.error) throw retry.error;
                data = retry.data;
            }
            
            if (data) {
                const newMeeting = mapMeeting(data);
                const isSameMonth = format(date, 'MM-yyyy') === format(currentMonth, 'MM-yyyy');
                if (isSameMonth) {
                    setMeetings(prev => [newMeeting, ...prev]);
                }
            }

            showToast('สร้างห้องประชุมใหม่แล้ว 📝', 'success');
            return data.id;
        } catch (err: any) {
            showToast('สร้างไม่สำเร็จ: ' + err.message, 'error');
            return null;
        }
    };

    const updateMeeting = async (id: string, updates: Partial<MeetingLog>) => {
        try {
            const existing = meetings.find(m => m.id === id);
            const mergedMeta = {
                meetingType: updates.meetingType !== undefined ? updates.meetingType : existing?.meetingType,
                meetUrl: updates.meetUrl !== undefined ? updates.meetUrl : existing?.meetUrl,
                meetPlatform: updates.meetPlatform !== undefined ? updates.meetPlatform : existing?.meetPlatform,
                googleCalendarEventId: updates.googleCalendarEventId !== undefined ? updates.googleCalendarEventId : existing?.googleCalendarEventId,
                googleCalendarLink: updates.googleCalendarLink !== undefined ? updates.googleCalendarLink : existing?.googleCalendarLink
            };

            const basePayload: any = { updated_at: new Date().toISOString() };
            if (updates.title !== undefined) basePayload.title = updates.title;
            if (updates.content !== undefined) basePayload.content = updates.content;
            if (updates.sheets !== undefined) basePayload.sheets = updates.sheets;
            if (updates.decisions !== undefined) basePayload.decisions = updates.decisions;
            if (updates.startTime !== undefined) basePayload.start_time = updates.startTime;
            if (updates.endTime !== undefined) basePayload.end_time = updates.endTime;
            if (updates.attendance !== undefined) basePayload.attendance = updates.attendance;
            
            if (updates.date) {
                const d = new Date(updates.date);
                if (isValid(d)) basePayload.date = format(d, 'yyyy-MM-dd');
            }
            
            if (updates.attendees !== undefined) basePayload.attendees = updates.attendees;
            if (updates.tags !== undefined) basePayload.tags = updates.tags;
            if (updates.category !== undefined) basePayload.category = updates.category;
            if (updates.referenceMeetingId !== undefined) basePayload.reference_meeting_id = updates.referenceMeetingId;
            if (updates.agenda !== undefined) basePayload.agenda = updates.agenda;

            const hasOnlineUpdates =
                updates.meetingType !== undefined ||
                updates.meetUrl !== undefined ||
                updates.meetPlatform !== undefined ||
                updates.googleCalendarEventId !== undefined ||
                updates.googleCalendarLink !== undefined;

            if (updates.assets !== undefined || hasOnlineUpdates) {
                const baseAssets = updates.assets !== undefined ? updates.assets : (existing?.assets || []);
                basePayload.assets = encodeOnlineMetaIntoAssets(baseAssets, mergedMeta);
            }

            const extendedPayload: any = { ...basePayload };
            if (updates.meetingType !== undefined) extendedPayload.meeting_type = updates.meetingType;
            if (updates.meetUrl !== undefined) extendedPayload.meet_url = updates.meetUrl || null;
            if (updates.meetPlatform !== undefined) extendedPayload.meet_platform = updates.meetPlatform || null;
            if (updates.googleCalendarEventId !== undefined) extendedPayload.google_calendar_event_id = updates.googleCalendarEventId || null;
            if (updates.googleCalendarLink !== undefined) extendedPayload.google_calendar_link = updates.googleCalendarLink || null;

            let { error } = await supabase.from('meeting_logs').update(extendedPayload).eq('id', id);
            if (error && hasOnlineUpdates) {
                const retry = await supabase.from('meeting_logs').update(basePayload).eq('id', id);
                error = retry.error;
            }
            if (error) throw error;
            
            setMeetings(prev => prev.map(m => m.id === id ? { ...m, ...updates } : m));
        } catch (err: any) {
            console.error(err);
            showToast('บันทึกไม่สำเร็จ', 'error');
        }
    };

    const deleteMeeting = async (id: string) => {
        const target = meetings.find(m => m.id === id) || historyMeetings.find(m => m.id === id);
        const hasCalendarSync = Boolean(target?.googleCalendarEventId);
        const confirmMsg = hasCalendarSync
            ? 'ยืนยันการลบบันทึกการประชุมนี้ใช่หรือไม่? (ระบบจะลบนัดหมายออกจาก Google Calendar และส่งอีเมลแจ้งยกเลิกผู้เข้าร่วมโดยอัตโนมัติ)'
            : 'ยืนยันการลบบันทึกนี้ใช่หรือไม่?';

        const confirmed = await showConfirm(confirmMsg, 'ลบบันทึกการประชุม');
        if (!confirmed) return;
        try {
            if (target?.googleCalendarEventId) {
                try {
                    await deleteGoogleCalendarEventApi(target.googleCalendarEventId, true);
                } catch (calErr) {
                    console.warn('Google Calendar event delete warning:', calErr);
                }
            }
            const { error } = await supabase.from('meeting_logs').delete().eq('id', id);
            if (error) throw error;
            setMeetings(prev => prev.filter(m => m.id !== id));
            setHistoryMeetings(prev => prev.filter(m => m.id !== id));
            showToast(hasCalendarSync ? 'ลบการประชุมและยกเลิกนัดใน Google Calendar เรียบร้อย' : 'ลบเรียบร้อย', 'info');
        } catch (err) {
            showToast('ลบไม่สำเร็จ', 'error');
        }
    };

    const value = useMemo(() => ({
        meetings,
        historyMeetings,
        isLoading,
        isHistoryLoading,
        hasMore,
        historyHasMore,
        currentMonth,
        setCurrentMonth,
        fetchMeetingDetail,
        loadMoreMeetings,
        loadMoreHistory,
        createMeeting,
        updateMeeting,
        deleteMeeting
    }), [meetings, historyMeetings, isLoading, isHistoryLoading, hasMore, historyHasMore, currentMonth, fetchMeetingDetail, loadMoreMeetings, loadMoreHistory]);

    return <MeetingContext.Provider value={value}>{children}</MeetingContext.Provider>;
};

export const useMeetingContext = () => {
    const context = useContext(MeetingContext);
    if (!context) throw new Error('useMeetingContext must be used within MeetingProvider');
    return context;
};
