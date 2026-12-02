import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { User, ViewMode } from '../types';
import { format, subDays } from 'date-fns';
import { getActiveOrgIdSync, getOrgChannelName } from '../lib/tenantStorage';
import {
  QC_REVISION_ACK_EVENT,
  QC_REVISION_UPDATED_EVENT,
  isReviewAcknowledgedByUser,
  isUserMemberOfTask
} from '../utils/revisionHelpers';

export const BADGE_SUPPORTED_VIEWS: ReadonlySet<ViewMode> = new Set<ViewMode>([
  'QUALITY_GATE',
  'FEEDBACK',
  'TEAM',
  'DUTY',
  'ATTENDANCE',
  'FINANCE',
  'DASHBOARD',
  'KPI',
  'WIKI',
  'CHAT',
  'COMPANY_CHECKLIST'
]);

// Table to ViewMode(s) mapping for precise targeted updates
const TABLE_VIEWS_MAP: Record<string, ViewMode[]> = {
  task_reviews: ['QUALITY_GATE', 'DASHBOARD'],
  feedbacks: ['FEEDBACK'],
  profiles: ['TEAM'],
  duties: ['DUTY'],
  leave_requests: ['ATTENDANCE'],
  contents: ['FINANCE'],
  tasks: ['DASHBOARD'],
  kpi_records: ['KPI'],
  wiki_articles: ['WIKI'],
  team_messages: ['CHAT']
};

type BadgeListener = (count: number) => void;
type GlobalBadgeListener = () => void;

class SidebarBadgeManager {
  private counts: Map<ViewMode, number> = new Map();
  private urgentAlerts: Map<ViewMode, boolean> = new Map();
  private unacknowledgedRevisionCount = 0;
  private listeners: Map<ViewMode, Set<BadgeListener>> = new Map();
  private globalListeners: Set<GlobalBadgeListener> = new Set();
  private activeChannel: RealtimeChannel | null = null;
  private activeOrgId: string = getActiveOrgIdSync();
  private currentUser: User | null = null;
  private subscriberCount = 0;
  private teardownTimer: ReturnType<typeof setTimeout> | null = null;
  private debounceTimers: Map<ViewMode, ReturnType<typeof setTimeout>> = new Map();
  private isFetchingMap: Map<ViewMode, boolean> = new Map();
  private hasInitialized = false;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('juijui-chat-read', this.handleChatRead);
      window.addEventListener('focus', this.handleWindowFocus);
      window.addEventListener(QC_REVISION_ACK_EVENT, this.handleRevisionEvent);
      window.addEventListener(QC_REVISION_UPDATED_EVENT, this.handleRevisionEvent);
      window.addEventListener('org-workspace-switched', this.handleWorkspaceSwitch);
    }
  }

  private handleChatRead = () => {
    this.setCount('CHAT', 0);
  };

  private handleWindowFocus = () => {
    if (this.currentUser && this.hasInitialized) {
      this.refreshAllCounts();
    }
  };

  private handleRevisionEvent = () => {
    if (!this.currentUser) return;
    // Immediately re-evaluate QUALITY_GATE & DASHBOARD badges on ack or new submission
    this.fetchViewCount('QUALITY_GATE');
    this.fetchViewCount('DASHBOARD');
  };

  private handleWorkspaceSwitch = (e: Event) => {
    const customEvent = e as CustomEvent<{ orgId?: string }>;
    this.activeOrgId = customEvent.detail?.orgId || getActiveOrgIdSync();
    this.counts.clear();
    this.urgentAlerts.clear();
    this.unacknowledgedRevisionCount = 0;
    this.notifyGlobalListeners();
    if (this.currentUser) {
      this.teardown();
      this.setupUnifiedChannel(this.currentUser);
      this.refreshAllCounts();
    }
  };

  public getCount(view: ViewMode): number {
    return this.counts.get(view) ?? 0;
  }

  public hasUrgentAlert(view: ViewMode): boolean {
    return this.urgentAlerts.get(view) === true;
  }

  public getUnacknowledgedRevisionCount(): number {
    return this.unacknowledgedRevisionCount;
  }

  /**
   * Computes aggregated alerts for views NOT currently visible in the mobile bottom dock
   * so the "Menu" button can surface a clear red dot when QUALITY_GATE or other hidden views have alerts.
   */
  public getHiddenMenuAlertSummary(visibleDockViews: ReadonlySet<string>): {
    totalCount: number;
    hasUrgentRevision: boolean;
  } {
    let totalCount = 0;
    let hasUrgentRevision = false;

    const priorityHiddenViews: ViewMode[] = ['QUALITY_GATE', 'DUTY', 'ATTENDANCE', 'FEEDBACK', 'TEAM'];
    priorityHiddenViews.forEach((view) => {
      if (visibleDockViews.has(view)) return;
      const c = this.getCount(view);
      if (c > 0) {
        totalCount += c;
      }
      if (view === 'QUALITY_GATE' && this.hasUrgentAlert('QUALITY_GATE')) {
        hasUrgentRevision = true;
      }
    });

    return { totalCount, hasUrgentRevision };
  }

  private notifyGlobalListeners() {
    this.globalListeners.forEach(listener => {
      try {
        listener();
      } catch (err) {
        console.error('[BadgeManager] Global listener error:', err);
      }
    });
  }

  private setCount(view: ViewMode, count: number, isUrgent?: boolean) {
    const prevCount = this.counts.get(view);
    const prevUrgent = this.urgentAlerts.get(view) ?? false;
    const nextUrgent = isUrgent ?? prevUrgent;

    if (prevCount === count && prevUrgent === nextUrgent) return;
    this.counts.set(view, count);
    if (isUrgent !== undefined) {
      this.urgentAlerts.set(view, isUrgent);
    }

    const viewListeners = this.listeners.get(view);
    if (viewListeners) {
      viewListeners.forEach(listener => {
        try {
          listener(count);
        } catch (err) {
          console.error(`[BadgeManager] Listener error for ${view}:`, err);
        }
      });
    }
    this.notifyGlobalListeners();
  }

  public subscribe(view: ViewMode, listener: BadgeListener): () => void {
    if (!this.listeners.has(view)) {
      this.listeners.set(view, new Set());
    }
    this.listeners.get(view)!.add(listener);

    // Provide initial cached value immediately
    listener(this.getCount(view));

    return () => {
      const viewListeners = this.listeners.get(view);
      if (viewListeners) {
        viewListeners.delete(listener);
      }
    };
  }

  public subscribeGlobal(listener: GlobalBadgeListener): () => void {
    this.globalListeners.add(listener);
    listener();
    return () => {
      this.globalListeners.delete(listener);
    };
  }

  /**
   * Single Unified Realtime Channel Registration with Reference Counting.
   * Multiple badges share exactly ONE channel.
   */
  public register(currentUser: User): () => void {
    this.currentUser = currentUser;
    this.subscriberCount++;

    if (this.teardownTimer) {
      clearTimeout(this.teardownTimer);
      this.teardownTimer = null;
    }

    if (!this.activeChannel) {
      this.setupUnifiedChannel(currentUser);
    }

    if (!this.hasInitialized) {
      this.refreshAllCounts();
    }

    return () => {
      this.subscriberCount--;
      if (this.subscriberCount <= 0) {
        this.teardownTimer = setTimeout(() => {
          if (this.subscriberCount <= 0) {
            this.teardown();
          }
        }, 30000);
      }
    };
  }

  private setupUnifiedChannel(currentUser: User) {
    const currentOrgId = this.activeOrgId || getActiveOrgIdSync();
    const channelTopic = getOrgChannelName(`unified-sidebar-badges-${currentUser.id}`, currentOrgId);

    const existing = supabase.getChannels().find(ch => ch.topic === `realtime:${channelTopic}`);
    if (existing) {
      supabase.removeChannel(existing);
    }

    const channel = supabase.channel(channelTopic);

    Object.entries(TABLE_VIEWS_MAP).forEach(([table, views]) => {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        () => {
          views.forEach(view => this.debouncedRefresh(view));
        }
      );
    });

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        this.refreshAllCounts();
      }
    });

    this.activeChannel = channel;
  }

  public debouncedRefresh(view: ViewMode) {
    const existingTimer = this.debounceTimers.get(view);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    const timer = setTimeout(() => {
      this.debounceTimers.delete(view);
      this.fetchViewCount(view);
    }, 400);

    this.debounceTimers.set(view, timer);
  }

  public refreshAllCounts() {
    if (!this.currentUser) return;
    this.hasInitialized = true;

    const viewsToFetch: ViewMode[] = [
      'QUALITY_GATE',
      'FEEDBACK',
      'TEAM',
      'DUTY',
      'ATTENDANCE',
      'FINANCE',
      'DASHBOARD',
      'KPI',
      'WIKI',
      'CHAT'
    ];

    viewsToFetch.forEach(view => {
      this.fetchViewCount(view);
    });
  }

  public async fetchViewCount(view: ViewMode) {
    if (!this.currentUser) return;
    if (this.isFetchingMap.get(view)) return;

    this.isFetchingMap.set(view, true);
    try {
      const result = await this.queryCountFromDatabase(view, this.currentUser);
      this.setCount(view, result.count, result.isUrgent);
    } catch (err) {
      console.error(`[BadgeManager] Failed fetching count for ${view}:`, err);
    } finally {
      this.isFetchingMap.set(view, false);
    }
  }

  private async computeRevisionCounts(currentUser: User): Promise<{
    pendingCount: number;
    unacknowledgedReviseCount: number;
  }> {
    const isAdmin = currentUser.role === 'ADMIN';
    const currentOrgId = this.activeOrgId || getActiveOrgIdSync();

    const fullSelect =
      'id, task_id, content_id, round, status, acknowledged_by, task:tasks(assignee_ids), content:contents(assignee_ids, idea_owner_ids, editor_ids)';
    const fallbackSelect =
      'id, task_id, content_id, round, status, task:tasks(assignee_ids), content:contents(assignee_ids, idea_owner_ids, editor_ids)';

    let query = supabase
      .from('task_reviews')
      .select(fullSelect)
      .order('round', { ascending: false })
      .limit(300);

    if (currentOrgId) {
      query = query.eq('org_id', currentOrgId);
    }

    let { data, error } = await query;

    if (error && (error.message?.includes('acknowledged_by') || error.code === '42703')) {
      let retryQuery = supabase
        .from('task_reviews')
        .select(fallbackSelect)
        .order('round', { ascending: false })
        .limit(300);
      if (currentOrgId) {
        retryQuery = retryQuery.eq('org_id', currentOrgId);
      }
      const retry = await retryQuery;
      data = retry.data as any;
      error = retry.error;
    }

    if (error || !Array.isArray(data)) {
      return { pendingCount: 0, unacknowledgedReviseCount: 0 };
    }

    // Keep strictly the latest round per task/content
    const latestByTarget = new Map<string, any>();
    for (const row of data) {
      const targetId = row.task_id || row.content_id;
      if (!targetId) continue;
      const existing = latestByTarget.get(targetId);
      if (!existing || (row.round || 0) > (existing.round || 0)) {
        latestByTarget.set(targetId, row);
      }
    }

    let pendingCount = 0;
    let unacknowledgedReviseCount = 0;

    latestByTarget.forEach((row) => {
      const source = row.content || row.task;
      const isMember = isUserMemberOfTask(source, currentUser.id);

      if (row.status === 'PENDING') {
        if (isAdmin || isMember) {
          pendingCount++;
        }
      } else if (row.status === 'REVISE' && isMember) {
        const acknowledgedBy = Array.isArray(row.acknowledged_by) ? row.acknowledged_by : [];
        if (!isReviewAcknowledgedByUser({ id: row.id, acknowledgedBy }, currentUser.id)) {
          unacknowledgedReviseCount++;
        }
      }
    });

    this.unacknowledgedRevisionCount = unacknowledgedReviseCount;
    return { pendingCount, unacknowledgedReviseCount };
  }

  private async queryCountFromDatabase(
    view: ViewMode,
    currentUser: User
  ): Promise<{ count: number; isUrgent?: boolean }> {
    const isAdmin = currentUser.role === 'ADMIN';
    const todayStr = format(new Date(), 'yyyy-MM-dd');

    switch (view) {
      case 'QUALITY_GATE': {
        const { pendingCount, unacknowledgedReviseCount } = await this.computeRevisionCounts(currentUser);
        if (unacknowledgedReviseCount > 0) {
          return {
            count: isAdmin ? pendingCount + unacknowledgedReviseCount : unacknowledgedReviseCount,
            isUrgent: true
          };
        }
        return {
          count: pendingCount,
          isUrgent: false
        };
      }

      case 'FEEDBACK': {
        if (!isAdmin) return { count: 0 };
        const { count } = await supabase
          .from('feedbacks')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'PENDING');
        return { count: count || 0 };
      }

      case 'TEAM': {
        if (!isAdmin) return { count: 0 };
        const { count } = await supabase
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('is_approved', false);
        return { count: count || 0 };
      }

      case 'DUTY': {
        const { count } = await supabase
          .from('duties')
          .select('id', { count: 'exact', head: true })
          .eq('assignee_id', currentUser.id)
          .eq('date', todayStr)
          .eq('is_done', false);
        return { count: count || 0 };
      }

      case 'ATTENDANCE': {
        if (!isAdmin) return { count: 0 };
        const { count } = await supabase
          .from('leave_requests')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'PENDING');
        return { count: count || 0 };
      }

      case 'FINANCE': {
        if (!isAdmin) return { count: 0 };
        const { data: unlinkedData } = await supabase
          .from('contents')
          .select('shoot_date, shoot_location')
          .is('shoot_trip_id', null)
          .not('shoot_date', 'is', null)
          .not('shoot_location', 'is', null);

        if (!unlinkedData) return { count: 0 };
        const groups = new Set<string>();
        unlinkedData.forEach((c: any) => {
          const date = c.shoot_date?.split('T')[0];
          const loc = c.shoot_location?.trim().toLowerCase();
          if (date && loc) groups.add(`${date}_${loc}`);
        });
        return { count: groups.size };
      }

      case 'DASHBOARD': {
        const [{ count: overdueCount }, { unacknowledgedReviseCount }] = await Promise.all([
          supabase
            .from('tasks')
            .select('id', { count: 'exact', head: true })
            .contains('assignee_ids', [currentUser.id])
            .lt('end_date', todayStr)
            .not('status', 'eq', 'COMPLETED'),
          this.computeRevisionCounts(currentUser)
        ]);
        const total = (overdueCount || 0) + unacknowledgedReviseCount;
        return {
          count: total,
          isUrgent: unacknowledgedReviseCount > 0
        };
      }

      case 'KPI': {
        if (!isAdmin) return { count: 0 };
        const monthKey = format(new Date(), 'yyyy-MM');
        const { count } = await supabase
          .from('kpi_records')
          .select('id', { count: 'exact', head: true })
          .eq('month_key', monthKey)
          .eq('status', 'PENDING');
        return { count: count || 0 };
      }

      case 'WIKI': {
        const threshold = subDays(new Date(), 2).toISOString();
        const { count } = await supabase
          .from('wiki_articles')
          .select('id', { count: 'exact', head: true })
          .gt('updated_at', threshold);
        return { count: count || 0 };
      }

      case 'CHAT': {
        const lastRead = currentUser.lastReadChatAt || new Date(0);
        const { count, error } = await supabase
          .from('team_messages')
          .select('*', { count: 'exact', head: true })
          .gt('created_at', lastRead.toISOString())
          .neq('user_id', currentUser.id);
        return { count: !error ? count || 0 : 0 };
      }

      default:
        return { count: 0 };
    }
  }

  private teardown() {
    if (this.activeChannel) {
      supabase.removeChannel(this.activeChannel);
      this.activeChannel = null;
    }
    this.debounceTimers.forEach(t => clearTimeout(t));
    this.debounceTimers.clear();
    this.hasInitialized = false;
  }
}

export const sidebarBadgeManager = new SidebarBadgeManager();
