import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, parseISO, isValid } from 'date-fns';
import { type Variants } from 'framer-motion';

export interface StockFilterState {
    channels: string[];
    statuses: string[];
    formats: string[];
    pillars: string[];
    categories: string[];
    shootDateStart: string;
    shootDateEnd: string;
}

export type StockFilterTabId = 'WORKFLOW' | 'DNA' | 'TIMELINE';

export type DatePresetKey = 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH';

export interface FilterOptionItem {
    id: string;
    label: string;
    colorHex?: string;
}

export const EMPTY_STOCK_FILTERS: StockFilterState = {
    channels: [],
    statuses: [],
    formats: [],
    pillars: [],
    categories: [],
    shootDateStart: '',
    shootDateEnd: ''
};

export const tabPanelVariants: Variants = {
    hidden: { opacity: 0, y: 6 },
    visible: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.16, ease: [0.16, 1, 0.3, 1] as const }
    },
    exit: {
        opacity: 0,
        y: -6,
        transition: { duration: 0.12, ease: [0.4, 0, 1, 1] as const }
    }
};

export const parseLocalIsoDate = (dateStr: string): Date | undefined => {
    if (!dateStr) return undefined;
    const parsed = parseISO(dateStr);
    return isValid(parsed) ? parsed : undefined;
};

export const getPresetRange = (preset: DatePresetKey): { start: string; end: string } => {
    const now = new Date();
    if (preset === 'TODAY') {
        const todayStr = format(now, 'yyyy-MM-dd');
        return { start: todayStr, end: todayStr };
    }
    if (preset === 'THIS_WEEK') {
        const start = startOfWeek(now, { weekStartsOn: 1 });
        const end = endOfWeek(now, { weekStartsOn: 1 });
        return {
            start: format(start, 'yyyy-MM-dd'),
            end: format(end, 'yyyy-MM-dd')
        };
    }
    const start = startOfMonth(now);
    const end = endOfMonth(now);
    return {
        start: format(start, 'yyyy-MM-dd'),
        end: format(end, 'yyyy-MM-dd')
    };
};
