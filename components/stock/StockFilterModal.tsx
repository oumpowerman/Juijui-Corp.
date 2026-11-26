import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import { X, Filter, RotateCcw, Layers, CalendarDays, Radio } from 'lucide-react';
import { Channel, MasterOption } from '../../types';
import BaseModal from '../common/BaseModal';
import { getHexFromColorClass } from '../../utils/color';
import {
    StockFilterState,
    StockFilterTabId,
    DatePresetKey,
    FilterOptionItem,
    EMPTY_STOCK_FILTERS,
    tabPanelVariants,
    getPresetRange
} from './filter/StockFilterTypes';
import StockWorkflowTab from './filter/StockWorkflowTab';
import StockDnaTab from './filter/StockDnaTab';
import StockTimelineTab from './filter/StockTimelineTab';

export type { StockFilterState, StockFilterTabId };

interface StockFilterModalProps {
    isOpen: boolean;
    onClose: () => void;
    channels: Channel[];
    masterOptions: MasterOption[];
    filters: StockFilterState;
    onApply: (newFilters: StockFilterState) => void;
}

const StockFilterModal: React.FC<StockFilterModalProps> = ({
    isOpen,
    onClose,
    channels,
    masterOptions,
    filters,
    onApply
}) => {
    const [localFilters, setLocalFilters] = useState<StockFilterState>(filters);
    const [activeTab, setActiveTab] = useState<StockFilterTabId>('WORKFLOW');
    const [isStartOpen, setIsStartOpen] = useState(false);
    const [isEndOpen, setIsEndOpen] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setLocalFilters(filters);
            setActiveTab('WORKFLOW');
        }
    }, [isOpen, filters]);

    const statusItems = useMemo<FilterOptionItem[]>(
        () =>
            masterOptions
                .filter((o) => o.type === 'STATUS' && o.isActive)
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((o) => ({ id: o.key, label: o.label, colorHex: getHexFromColorClass(o.color) })),
        [masterOptions]
    );

    const formatItems = useMemo<FilterOptionItem[]>(
        () =>
            masterOptions
                .filter((o) => o.type === 'FORMAT' && o.isActive)
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((o) => ({ id: o.key, label: o.label, colorHex: getHexFromColorClass(o.color) })),
        [masterOptions]
    );

    const pillarItems = useMemo<FilterOptionItem[]>(
        () =>
            masterOptions
                .filter((o) => o.type === 'PILLAR' && o.isActive)
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((o) => ({ id: o.key, label: o.label, colorHex: getHexFromColorClass(o.color) })),
        [masterOptions]
    );

    const categoryItems = useMemo<FilterOptionItem[]>(
        () =>
            masterOptions
                .filter((o) => o.type === 'CATEGORY' && o.isActive)
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((o) => ({ id: o.key, label: o.label, colorHex: getHexFromColorClass(o.color) })),
        [masterOptions]
    );

    const toggleArrayItem = useCallback(
        (key: 'channels' | 'statuses' | 'formats' | 'pillars' | 'categories', value: string) => {
            setLocalFilters((prev) => {
                const currentList = prev[key];
                const updated = currentList.includes(value)
                    ? currentList.filter((item) => item !== value)
                    : [...currentList, value];
                return { ...prev, [key]: updated };
            });
        },
        []
    );

    const toggleBatchItems = useCallback(
        (key: 'channels' | 'statuses' | 'formats' | 'pillars' | 'categories', batchIds: string[]) => {
            setLocalFilters((prev) => {
                const currentList = prev[key];
                const allSelected = batchIds.length > 0 && batchIds.every((id) => currentList.includes(id));
                const nextList = allSelected
                    ? currentList.filter((id) => !batchIds.includes(id))
                    : Array.from(new Set([...currentList, ...batchIds]));
                return { ...prev, [key]: nextList };
            });
        },
        []
    );

    const handleDateChange = useCallback((key: 'shootDateStart' | 'shootDateEnd', value: string) => {
        setLocalFilters((prev) => {
            if (key === 'shootDateStart' && value && prev.shootDateEnd && value > prev.shootDateEnd) {
                return { ...prev, shootDateStart: value, shootDateEnd: '' };
            }
            if (key === 'shootDateEnd' && value && prev.shootDateStart && value < prev.shootDateStart) {
                return { ...prev, shootDateStart: value, shootDateEnd: value };
            }
            return { ...prev, [key]: value };
        });
    }, []);

    const handleApplyDatePreset = useCallback((preset: DatePresetKey) => {
        const range = getPresetRange(preset);
        setLocalFilters((prev) => {
            const isAlreadyActive =
                prev.shootDateStart === range.start && prev.shootDateEnd === range.end;
            if (isAlreadyActive) {
                return { ...prev, shootDateStart: '', shootDateEnd: '' };
            }
            return {
                ...prev,
                shootDateStart: range.start,
                shootDateEnd: range.end
            };
        });
    }, []);

    const handleClearTimeline = useCallback(() => {
        setLocalFilters((prev) => ({
            ...prev,
            shootDateStart: '',
            shootDateEnd: ''
        }));
    }, []);

    const handleReset = useCallback(() => {
        setLocalFilters(EMPTY_STOCK_FILTERS);
    }, []);

    const handleApply = useCallback(() => {
        onApply(localFilters);
        onClose();
    }, [localFilters, onApply, onClose]);

    // Exact active item badge counts per tab
    const countWorkflow = localFilters.channels.length + localFilters.statuses.length;
    const countDNA =
        localFilters.formats.length + localFilters.pillars.length + localFilters.categories.length;
    const countTimeline =
        (localFilters.shootDateStart ? 1 : 0) + (localFilters.shootDateEnd ? 1 : 0);
    const totalActiveCount = countWorkflow + countDNA + countTimeline;

    const tabs = useMemo(
        () => [
            { id: 'WORKFLOW' as const, label: 'ช่องทางและสถานะ', icon: Radio, count: countWorkflow },
            { id: 'DNA' as const, label: 'Content DNA', icon: Layers, count: countDNA },
            { id: 'TIMELINE' as const, label: 'ช่วงเวลา', icon: CalendarDays, count: countTimeline }
        ],
        [countWorkflow, countDNA, countTimeline]
    );

    return (
        <MotionConfig reducedMotion="user">
            <BaseModal
                isOpen={isOpen}
                onClose={onClose}
                zIndex={10000}
                closeOnEscape={!isStartOpen && !isEndOpen}
                backdropClassName="bg-slate-900/45 backdrop-blur-sm"
                windowClassName="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col h-[82dvh] sm:h-[600px] max-h-[92dvh] sm:max-h-[86dvh] border border-slate-200 font-sans"
            >
                {/* Mobile Bottom-Sheet Drag Handle */}
                <div className="sm:hidden flex justify-center pt-2 pb-0.5 shrink-0 bg-white">
                    <span className="w-9 h-1 rounded-full bg-slate-200" aria-hidden="true" />
                </div>

                {/* 1. Compact Header (shrink-0) */}
                <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-slate-200 bg-white flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
                            <Filter className="w-4 h-4" />
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                            ตัวกรองคลังคอนเทนต์
                        </h3>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="ปิดหน้าต่างตัวกรอง"
                        className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* 2. Horizontal 3-Tab Navbar (shrink-0) */}
                <nav
                    aria-label="หมวดหมู่ตัวกรองคลังคอนเทนต์"
                    className="shrink-0 px-4 sm:px-5 py-2 bg-slate-50/80 border-b border-slate-200 overflow-x-auto scrollbar-hide"
                >
                    <div className="flex items-center gap-1.5 p-1 bg-slate-200/60 rounded-xl min-w-max sm:min-w-0">
                        {tabs.map((tab) => {
                            const Icon = tab.icon;
                            const isActive = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    aria-current={isActive ? 'page' : undefined}
                                    className={`relative flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer select-none ${
                                        isActive
                                            ? 'text-indigo-700'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    {isActive && (
                                        <motion.span
                                            layoutId="stockFilterNavbarPill"
                                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                            className="absolute inset-0 bg-white rounded-lg shadow-xs border border-slate-200/80"
                                        />
                                    )}

                                    <span className="relative z-10 flex items-center gap-1.5">
                                        <Icon
                                            className={`w-3.5 h-3.5 shrink-0 ${
                                                isActive ? 'text-indigo-600' : 'text-slate-400'
                                            }`}
                                        />
                                        <span>{tab.label}</span>
                                        <AnimatePresence>
                                            {tab.count > 0 && (
                                                <motion.span
                                                    key={`badge-${tab.id}`}
                                                    initial={{ opacity: 0, scale: 0.7 }}
                                                    animate={{ opacity: 1, scale: 1 }}
                                                    exit={{ opacity: 0, scale: 0.7 }}
                                                    transition={{ duration: 0.14 }}
                                                    className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none tabular-nums ${
                                                        isActive
                                                            ? 'bg-indigo-600 text-white'
                                                            : 'bg-indigo-100 text-indigo-700'
                                                    }`}
                                                >
                                                    +{tab.count}
                                                </motion.span>
                                            )}
                                        </AnimatePresence>
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </nav>

                {/* 3. Fixed-Frame Scrollable Tab Content (flex-1 min-h-0 overflow-y-auto) */}
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 bg-white">
                    <AnimatePresence mode="wait" initial={false}>
                        {activeTab === 'WORKFLOW' && (
                            <motion.div
                                key="WORKFLOW"
                                variants={tabPanelVariants}
                                initial="hidden"
                                animate="visible"
                                exit="exit"
                            >
                                <StockWorkflowTab
                                    channels={channels}
                                    statusItems={statusItems}
                                    selectedChannels={localFilters.channels}
                                    selectedStatuses={localFilters.statuses}
                                    onToggleChannel={(id) => toggleArrayItem('channels', id)}
                                    onToggleChannelGroup={(ids) => toggleBatchItems('channels', ids)}
                                    onToggleStatus={(key) => toggleArrayItem('statuses', key)}
                                    onToggleAllStatuses={(keys) => toggleBatchItems('statuses', keys)}
                                />
                            </motion.div>
                        )}

                        {activeTab === 'DNA' && (
                            <motion.div
                                key="DNA"
                                variants={tabPanelVariants}
                                initial="hidden"
                                animate="visible"
                                exit="exit"
                            >
                                <StockDnaTab
                                    formatItems={formatItems}
                                    pillarItems={pillarItems}
                                    categoryItems={categoryItems}
                                    selectedFormats={localFilters.formats}
                                    selectedPillars={localFilters.pillars}
                                    selectedCategories={localFilters.categories}
                                    onToggleFormat={(key) => toggleArrayItem('formats', key)}
                                    onTogglePillar={(key) => toggleArrayItem('pillars', key)}
                                    onToggleCategory={(key) => toggleArrayItem('categories', key)}
                                    onToggleSectionAll={(section, keys) => toggleBatchItems(section, keys)}
                                />
                            </motion.div>
                        )}

                        {activeTab === 'TIMELINE' && (
                            <motion.div
                                key="TIMELINE"
                                variants={tabPanelVariants}
                                initial="hidden"
                                animate="visible"
                                exit="exit"
                            >
                                <StockTimelineTab
                                    shootDateStart={localFilters.shootDateStart}
                                    shootDateEnd={localFilters.shootDateEnd}
                                    isStartOpen={isStartOpen}
                                    isEndOpen={isEndOpen}
                                    onOpenStart={setIsStartOpen}
                                    onOpenEnd={setIsEndOpen}
                                    onDateChange={handleDateChange}
                                    onApplyPreset={handleApplyDatePreset}
                                    onClearTimeline={handleClearTimeline}
                                />
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                {/* 4. Compact Single-Row Footer (shrink-0) */}
                <div className="shrink-0 px-4 sm:px-5 py-3 bg-slate-50/90 border-t border-slate-200 flex items-center justify-between gap-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                    <button
                        type="button"
                        onClick={handleReset}
                        disabled={totalActiveCount === 0}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:pointer-events-none flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>ล้างค่า</span>
                    </button>

                    <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        onClick={handleApply}
                        className="min-h-[38px] px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-sm flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                        <Filter className="w-3.5 h-3.5" />
                        <span>ดูผลลัพธ์</span>
                        {totalActiveCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-bold leading-none tabular-nums">
                                +{totalActiveCount}
                            </span>
                        )}
                    </motion.button>
                </div>
            </BaseModal>
        </MotionConfig>
    );
};

export default StockFilterModal;
