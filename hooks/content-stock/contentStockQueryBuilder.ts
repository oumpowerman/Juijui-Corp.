import { supabase } from '../../lib/supabase';
import { CONTENT_FULL_SELECT_FIELDS } from '../../lib/taskSchema';
import { StockFilters, StockSortConfig } from './types';

interface BuildStockQueryParams {
    page: number;
    pageSize: number;
    searchQuery: string;
    filters: StockFilters;
    sortConfig: StockSortConfig | null;
    isUsingMemoryFilter?: boolean;
}

/**
 * Applies search query and secondary filter conditions (channel, format, pillar, category, stock-only, shoot dates)
 * to any PostgREST query builder on the 'contents' table.
 */
export const applyStockCommonFilters = (
    query: any,
    filters: StockFilters,
    searchQuery?: string
): any => {
    // 1. Search Query
    if (searchQuery) {
        let searchTags: string[] = [];
        let cleanSearchQuery = searchQuery;
        
        const hashTags = searchQuery.match(/#\S+/g);
        if (hashTags) {
            searchTags = hashTags.map(tag => tag.slice(1).trim()).filter(Boolean);
            cleanSearchQuery = searchQuery.replace(/#\S+/g, '').trim();
        }

        if (searchTags.length > 0) {
            query = query.contains('tags', searchTags);
        }

        if (cleanSearchQuery) {
            query = query.or(`title.ilike.%${cleanSearchQuery}%,remark.ilike.%${cleanSearchQuery}%,shoot_location.ilike.%${cleanSearchQuery}%`);
        }
    }

    // 2. Channel Filter
    if (filters.channelId && filters.channelId.length > 0) {
        const hasNoChannel = filters.channelId.includes('NO_CHANNEL');
        const realChannels = filters.channelId.filter(id => id && id !== 'NO_CHANNEL' && id.trim() !== '');
        
        if (hasNoChannel && realChannels.length > 0) {
            query = query.or(`channel_id.in.(${realChannels.join(',')}),channel_id.is.null`);
        } else if (hasNoChannel) {
            query = query.is('channel_id', null);
        } else if (realChannels.length > 0) {
            query = query.in('channel_id', realChannels);
        }
    }
    
    // 3. Format, Pillar, Category
    if (filters.format && filters.format.length > 0) {
        query = query.overlaps('content_formats', filters.format);
    }
    
    if (filters.pillar && filters.pillar.length > 0) {
        const hasNoPillar = filters.pillar.includes('NO_PILLAR');
        const realPillars = filters.pillar.filter(p => p !== 'NO_PILLAR');
        if (hasNoPillar && realPillars.length > 0) {
            query = query.or(`pillar.in.(${realPillars.join(',')}),pillar.is.null,pillar.eq.`);
        } else if (hasNoPillar) {
            query = query.or('pillar.is.null,pillar.eq.');
        } else {
            query = query.in('pillar', realPillars);
        }
    }

    if (filters.category && filters.category.length > 0) {
        const hasNoCategory = filters.category.includes('NO_CATEGORY');
        const realCategories = filters.category.filter(c => c !== 'NO_CATEGORY');
        if (hasNoCategory && realCategories.length > 0) {
            query = query.or(`category.in.(${realCategories.join(',')}),category.is.null,category.eq.`);
        } else if (hasNoCategory) {
            query = query.or('category.is.null,category.eq.');
        } else {
            query = query.in('category', realCategories);
        }
    }
    
    // 4. Stock Only
    if (filters.showStockOnly) {
        query = query.eq('is_unscheduled', true);
    }

    // 5. Shoot Date Range Filter
    if (filters.hasShootDate) {
        query = query.not('shoot_date', 'is', null);
    }
    if (filters.shootDateStart) {
        query = query.gte('shoot_date', filters.shootDateStart);
    }
    if (filters.shootDateEnd) {
        query = query.lte('shoot_date', filters.shootDateEnd);
    }

    return query;
};

/**
 * Builds the main query for fetching content stock items with pagination, filters, and sorting.
 */
export const buildContentStockQuery = (
    { page, pageSize, searchQuery, filters, sortConfig, isUsingMemoryFilter }: BuildStockQueryParams,
    client = supabase
) => {
    let query = client
        .from('contents')
        .select(CONTENT_FULL_SELECT_FIELDS, { count: 'exact' });

    // Apply common search & secondary filters (searchQuery, channelId, format, pillar, category, stock-only, shoot dates)
    query = applyStockCommonFilters(query, filters, searchQuery);

    // Missing Storage
    if (filters.onlyMissingStorage) {
        query = query
            .or('local_path.is.null,and(drive_label.is.null,storage_hub_id.is.null)')
            .or('status.ilike.%edit%,status.ilike.%feedback%,status.ilike.%approve%,status.ilike.%done%,status.ilike.%publish%,status.ilike.%posted%,status.ilike.%complete%,status.ilike.%success%');
    }

    // Active vs Archive / Overdue Tab Logic
    if (filters.onlyOverdue) {
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        
        query = query
            .or('status.ilike.%done%,status.ilike.%publish%,status.ilike.%posted%,status.ilike.%complete%,status.ilike.%success%')
            .lte('end_date', sevenDaysAgo.toISOString())
            .eq('is_unscheduled', false)
            .neq('analytics_status', 'COMPLETE');

        if (filters.statuses && filters.statuses.length > 0) {
            query = query.in('status', filters.statuses);
        }
    } else if (filters.contentSubTab === 'ARCHIVE') {
        query = query.or('status.ilike.%done%,status.ilike.%publish%,status.ilike.%posted%,status.ilike.%complete%,status.ilike.%success%');
    } else {
        // Default to ACTIVE: exclude terminal statuses
        query = query
            .not('status', 'ilike', '%done%')
            .not('status', 'ilike', '%publish%')
            .not('status', 'ilike', '%posted%')
            .not('status', 'ilike', '%complete%')
            .not('status', 'ilike', '%success%');
        
        if (filters.statuses && filters.statuses.length > 0) {
            query = query.in('status', filters.statuses);
        }
    }

    // Sorting
    if (sortConfig) {
        const sortKeyMap: Record<string, string> = {
            'title': 'title_sort_key', 
            'status': 'status', 
            'date': 'end_date', 
            'publishDate': 'end_date',
            'shootDate': 'shoot_date',
            'remark': 'remark',
            'shortNote': 'remark',
            'ideaOwner': 'idea_owner_ids',
            'editor': 'editor_ids',
            'helper': 'assignee_ids',
            'createdAt': 'created_at'
        };
        const dbKey = sortKeyMap[sortConfig.key] || 'created_at';
        const isAsc = sortConfig.direction === 'asc';
        
        const isPublishDateSort = sortConfig.key === 'publishDate' || sortConfig.key === 'date';
        if (isPublishDateSort) {
            query = query.order('is_unscheduled', { ascending: true });
        }

        query = query.order(dbKey, { 
            ascending: isAsc,
            nullsFirst: false 
        });

        // Tie-breakers ensure deterministic pagination across pages
        if (sortConfig.key === 'title') {
            query = query.order('title', {
                ascending: isAsc,
                nullsFirst: false,
            });
        }
        query = query.order('id', { ascending: true });
    } else {
        query = query
            .order('created_at', { ascending: false })
            .order('id', { ascending: true });
    }

    // Pagination (bypassed if memory filter is active)
    if (!isUsingMemoryFilter) {
        const from = (page - 1) * pageSize;
        const to = from + pageSize - 1;
        query = query.range(from, to);
    }

    return query;
};

/**
 * Builds the query to count overdue analytics tasks,
 * respecting secondary filters (format, pillar, category, channel, date, search).
 */
export const buildOverdueCountQuery = (filters: StockFilters, searchQuery = '', client = supabase) => {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    let overdueQuery = client
        .from('contents')
        .select('*', { count: 'exact', head: true })
        .or('status.ilike.%done%,status.ilike.%publish%,status.ilike.%posted%,status.ilike.%complete%,status.ilike.%success%')
        .lte('end_date', sevenDaysAgo.toISOString())
        .eq('is_unscheduled', false)
        .neq('analytics_status', 'COMPLETE');

    // Apply common search & secondary filters (format, pillar, category, channel, dates, search)
    overdueQuery = applyStockCommonFilters(overdueQuery, filters, searchQuery);

    if (filters.statuses && filters.statuses.length > 0) {
        overdueQuery = overdueQuery.in('status', filters.statuses);
    }

    return overdueQuery;
};

/**
 * Builds the query to count tasks with missing storage (local_path or drive_label/storage_hub_id),
 * respecting secondary filters (format, pillar, category, channel, date, search).
 */
export const buildMissingStorageCountQuery = (filters: StockFilters, searchQuery = '', client = supabase) => {
    let missingStorageQuery = client
        .from('contents')
        .select('*', { count: 'exact', head: true })
        .or('local_path.is.null,and(drive_label.is.null,storage_hub_id.is.null)');

    if (filters.contentSubTab === 'ARCHIVE') {
        missingStorageQuery = missingStorageQuery
            .or('status.ilike.%done%,status.ilike.%publish%,status.ilike.%posted%,status.ilike.%complete%,status.ilike.%success%');
    } else {
        missingStorageQuery = missingStorageQuery
            .or('status.ilike.%edit%,status.ilike.%feedback%,status.ilike.%approve%');
    }

    // Apply common search & secondary filters (format, pillar, category, channel, dates, search)
    missingStorageQuery = applyStockCommonFilters(missingStorageQuery, filters, searchQuery);

    // If specific statuses were selected, restrict to them
    if (filters.statuses && filters.statuses.length > 0) {
        missingStorageQuery = missingStorageQuery.in('status', filters.statuses);
    }

    return missingStorageQuery;
};

/**
 * Builds query to count contents with unassigned channel (channel_id is null),
 * respecting the active content sub-tab (ACTIVE vs ARCHIVE).
 */
export const buildUnassignedChannelCountQuery = (subTab: 'ACTIVE' | 'ARCHIVE' = 'ACTIVE', client = supabase) => {
    let query = client
        .from('contents')
        .select('*', { count: 'exact', head: true })
        .is('channel_id', null);

    if (subTab === 'ARCHIVE') {
        query = query.or('status.ilike.%done%,status.ilike.%publish%,status.ilike.%posted%,status.ilike.%complete%,status.ilike.%success%');
    } else {
        query = query
            .not('status', 'ilike', '%done%')
            .not('status', 'ilike', '%publish%')
            .not('status', 'ilike', '%posted%')
            .not('status', 'ilike', '%complete%')
            .not('status', 'ilike', '%success%');
    }

    return query;
};
