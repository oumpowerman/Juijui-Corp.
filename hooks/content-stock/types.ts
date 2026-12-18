import { Dispatch, SetStateAction, RefObject } from 'react';
import { Task, Channel, User, MasterOption } from '../../types';
import { isStockTerminalStatus } from '../../config/status';
import { StockCSVValidationResult, ParsedStockItemPreview } from '../../services/stockImportValidator';
import { ImportSubmitProgress } from '../../utils/bulkStockImporter';

export interface ImportPartialAlert {
    succeededCount: number;
    remainingCount: number;
    errorRowCount: number;
    message: string;
}

export const VALID_SORT_KEYS = [
    'title',
    'status',
    'date',
    'remark',
    'publishDate',
    'shootDate',
    'shortNote',
    'ideaOwner',
    'editor',
    'helper',
    'createdAt',
] as const;

export type SortKey = (typeof VALID_SORT_KEYS)[number];
export type SortDirection = 'asc' | 'desc';

export const isValidSortKey = (val: string | null | undefined): val is SortKey =>
    Boolean(val && (VALID_SORT_KEYS as readonly string[]).includes(val));

const THAI_DIGIT_MAP: Record<string, string> = {
    '๐': '0',
    '๑': '1',
    '๒': '2',
    '๓': '3',
    '๔': '4',
    '๕': '5',
    '๖': '6',
    '๗': '7',
    '๘': '8',
    '๙': '9',
};

const normalizeTitleForNaturalSort = (raw: string | null | undefined): string =>
    (raw || '')
        .replace(/[๐-๙]/g, (d) => THAI_DIGIT_MAP[d] ?? d)
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();

const naturalTitleCollator = new Intl.Collator('th', {
    numeric: true,
    sensitivity: 'base',
});

/**
 * Compares two content titles using natural numeric sorting,
 * ignoring case and collapsing excess whitespace (matches DB compute_natural_sort_key).
 */
export const compareNaturalTitles = (
    aTitle: string | null | undefined,
    bTitle: string | null | undefined,
    direction: SortDirection = 'asc'
): number => {
    const normA = normalizeTitleForNaturalSort(aTitle);
    const normB = normalizeTitleForNaturalSort(bTitle);
    let cmp = naturalTitleCollator.compare(normA, normB);
    if (cmp === 0) {
        cmp = (aTitle || '').localeCompare(bTitle || '', 'th');
    }
    return direction === 'desc' ? -cmp : cmp;
};

export interface StockSortConfig {
    key: string;
    direction: 'asc' | 'desc';
}

export interface StockFilters {
    channelId: string[];
    format: string[];
    pillar: string[];
    category: string[];
    statuses: string[];
    hasShootDate: boolean;
    shootDateStart: string;
    shootDateEnd: string;
    showStockOnly: boolean;
    onlyOverdue: boolean;
    onlyMissingStorage: boolean;
    contentSubTab: 'ACTIVE' | 'ARCHIVE';
    checklistProgress: string[];
}

export interface UseContentStockProps {
    page: number;
    pageSize: number;
    searchQuery: string;
    filters: StockFilters;
    sortConfig: StockSortConfig | null;
    masterOptions?: MasterOption[];
}

export interface StockCacheEntry {
    contents: Task[];
    totalCount: number;
    overdueCount: number;
    missingStorageCount: number;
    timestamp: number;
}

/**
 * Global in-memory cache to prevent re-querying identical stock pages.
 */
export const stockCacheMap = new Map<string, StockCacheEntry>();

/**
 * Clears the stock query in-memory cache.
 */
export const clearStockCache = () => {
    stockCacheMap.clear();
};

/**
 * Checks if a status requires storage paths (Local Path or Drive Label).
 */
export const isStorageRequiredStatus = (status: string | undefined | null): boolean => {
    if (!status) return false;
    const s = status.trim().toUpperCase();
    return s.includes('EDIT') || s.includes('FEEDBACK') || s.includes('APPROVE') || s.includes('DONE') || s.includes('PUBLISH') || s.includes('POSTED');
};

/**
 * Checks if a task is missing local path or drive label when in a status that requires storage.
 */
export const checkIsMissingStorage = (task: Task | null | undefined): boolean => {
    if (!task) return false;
    if (!isStorageRequiredStatus(task.status)) return false;
    const hasLocal = !!task.localPath && task.localPath.trim() !== '';
    const hasDrive = (!!task.storageHubId && task.storageHubId.trim() !== '') || (!!task.driveLabel && task.driveLabel.trim() !== '');
    return !hasLocal || !hasDrive;
};

/**
 * Checks if a task is overdue for analytics (terminal status, scheduled, end date > 7 days ago, not complete).
 */
export const checkIsOverdue = (task: Task | null | undefined): boolean => {
    if (!task) return false;
    if (task.isUnscheduled) return false;
    if (!isStockTerminalStatus(task.status)) return false;
    if (task.analyticsStatus === 'COMPLETE') return false;
    if (!task.endDate) return false;
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const end = task.endDate instanceof Date ? task.endDate : new Date(task.endDate);
    return !isNaN(end.getTime()) && end <= sevenDaysAgo;
};

export interface StockFilterState {
    searchQuery: string;
    setSearchQuery: (val: string) => void;
    filterChannel: string[];
    setFilterChannel: Dispatch<SetStateAction<string[]>>;
    filterFormat: string[];
    setFilterFormat: Dispatch<SetStateAction<string[]>>;
    filterPillar: string[];
    setFilterPillar: Dispatch<SetStateAction<string[]>>;
    filterCategory: string[];
    setFilterCategory: Dispatch<SetStateAction<string[]>>;
    filterStatuses: string[];
    setFilterStatuses: Dispatch<SetStateAction<string[]>>;
    filterOnlyOverdue: boolean;
    setFilterOnlyOverdue: (val: boolean) => void;
    filterOnlyMissingStorage: boolean;
    setFilterOnlyMissingStorage: (val: boolean) => void;
    filterChecklistProgress: string[];
    setFilterChecklistProgress: (val: string[]) => void;
    filterHasShootDate: boolean;
    setFilterHasShootDate: (val: boolean) => void;
    filterShootDateStart: string;
    setFilterShootDateStart: (val: string) => void;
    filterShootDateEnd: string;
    setFilterShootDateEnd: (val: string) => void;
    showStockOnly: boolean;
    setShowStockOnly: (val: boolean) => void;
    isFiltering: boolean;
    clearFilters: () => void;
    hasActiveFilters: boolean;
    handleShareFilterLink?: () => void;
}

export interface StockViewState {
    viewTab: 'LIST' | 'QUEUE';
    setViewTab: (tab: 'LIST' | 'QUEUE') => void;
    contentSubTab: 'ACTIVE' | 'ARCHIVE';
    setContentSubTab: (tab: 'ACTIVE' | 'ARCHIVE' | ((prev: 'ACTIVE' | 'ARCHIVE') => 'ACTIVE' | 'ARCHIVE')) => void;
    currentPage: number;
    setCurrentPage: (page: number | ((prev: number) => number)) => void;
    itemsPerPage: number;
    sortConfig: { key: string; direction: 'asc' | 'desc' } | null;
    handleSort: (key: SortKey) => void;
    searchParams: URLSearchParams;
    setSearchParams: any;
}

export interface StockDataResult {
    paginatedTasks: Task[];
    totalCount: number;
    overdueCount: number;
    missingStorageCount: number;
    unassignedChannelCount: number;
    isLoading: boolean;
    isRefreshing: boolean;
    fetchContents: () => Promise<void>;
    refreshStock: () => Promise<void>;
    fetchUnassignedChannelCount: () => Promise<void>;
    updateLocalItem: (updatedTask: Task, isDelete?: boolean) => void;
    toggleShootQueue: (id: string, currentStatus: boolean) => Promise<boolean>;
    updateSubChecklistProgress: (id: string, progress: Record<string, boolean>) => Promise<boolean>;
}

export interface StockModalState {
    isInventoryModalOpen: boolean;
    setIsInventoryModalOpen: (open: boolean) => void;
    openInventoryModal: () => void;
    closeInventoryModal: () => void;

    isImportPreviewOpen: boolean;
    setIsImportPreviewOpen: (open: boolean) => void;
    importValidationResult: StockCSVValidationResult | null;
    setImportValidationResult: (res: StockCSVValidationResult | null) => void;
    isSubmittingImport: boolean;
    importProgress: ImportSubmitProgress | null;
    importPartialAlert: ImportPartialAlert | null;

    selectedContentForAnalytics: Task | null;
    setSelectedContentForAnalytics: (task: Task | null) => void;
}

export interface StockImportActions {
    fileInputRef: RefObject<HTMLInputElement>;
    isImporting: boolean;
    handleFileUpload: (event: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
    handleProcessFile: (file: File) => Promise<void>;
    handleExecuteImport: (itemsToInsert: ParsedStockItemPreview[]) => Promise<void>;
    handleDownloadTemplate: () => void;
}
