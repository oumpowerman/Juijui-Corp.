import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Check, Type, Layers, Tag } from 'lucide-react';
import { FilterOptionItem } from './StockFilterTypes';

interface StockDnaTabProps {
    formatItems: FilterOptionItem[];
    pillarItems: FilterOptionItem[];
    categoryItems: FilterOptionItem[];
    selectedFormats: string[];
    selectedPillars: string[];
    selectedCategories: string[];
    onToggleFormat: (key: string) => void;
    onTogglePillar: (key: string) => void;
    onToggleCategory: (key: string) => void;
    onToggleSectionAll: (section: 'formats' | 'pillars' | 'categories', keys: string[]) => void;
}

interface DnaSectionProps {
    title: string;
    icon: React.ComponentType<{ className?: string }>;
    items: FilterOptionItem[];
    selectedValues: string[];
    onToggle: (value: string) => void;
    onToggleAll: (keys: string[]) => void;
    emptyText: string;
}

const DnaSection: React.FC<DnaSectionProps> = ({
    title,
    icon: Icon,
    items,
    selectedValues,
    onToggle,
    onToggleAll,
    emptyText
}) => {
    const allKeys = useMemo(() => items.map((i) => i.id), [items]);
    const isAllSelected = allKeys.length > 0 && allKeys.every((key) => selectedValues.includes(key));

    return (
        <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-slate-600 flex items-center gap-1.5 min-w-0">
                    <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{title}</span>
                    {selectedValues.length > 0 && (
                        <span className="text-[11px] font-semibold text-indigo-600 tabular-nums shrink-0">
                            ({selectedValues.length})
                        </span>
                    )}
                </h4>

                {items.length > 1 && (
                    <button
                        type="button"
                        onClick={() => onToggleAll(allKeys)}
                        className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 shrink-0 cursor-pointer"
                    >
                        {isAllSelected ? 'ล้างหมวดนี้' : 'เลือกทั้งหมด'}
                    </button>
                )}
            </div>

            {items.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">{emptyText}</p>
            ) : (
                <div className="flex flex-wrap gap-2">
                    {items.map((opt) => {
                        const isSelected = selectedValues.includes(opt.id);
                        return (
                            <motion.button
                                key={opt.id}
                                type="button"
                                whileTap={{ scale: 0.96 }}
                                onClick={() => onToggle(opt.id)}
                                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-2 cursor-pointer select-none whitespace-nowrap ${
                                    isSelected
                                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                                }`}
                            >
                                {isSelected ? (
                                    <Check className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
                                ) : (
                                    <span
                                        className="w-2 h-2 rounded-full shrink-0"
                                        style={{ backgroundColor: opt.colorHex || '#6366f1' }}
                                        aria-hidden="true"
                                    />
                                )}
                                <span className="truncate max-w-[200px]">{opt.label}</span>
                            </motion.button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

const StockDnaTab: React.FC<StockDnaTabProps> = ({
    formatItems,
    pillarItems,
    categoryItems,
    selectedFormats,
    selectedPillars,
    selectedCategories,
    onToggleFormat,
    onTogglePillar,
    onToggleCategory,
    onToggleSectionAll
}) => (
    <div className="space-y-5">
        <DnaSection
            title="รูปแบบ (Format)"
            icon={Type}
            items={formatItems}
            selectedValues={selectedFormats}
            onToggle={onToggleFormat}
            onToggleAll={(keys) => onToggleSectionAll('formats', keys)}
            emptyText="ยังไม่มีตัวเลือกรูปแบบคอนเทนต์"
        />

        <div className="border-t border-slate-100 pt-4">
            <DnaSection
                title="แกนเนื้อหา (Pillar)"
                icon={Layers}
                items={pillarItems}
                selectedValues={selectedPillars}
                onToggle={onTogglePillar}
                onToggleAll={(keys) => onToggleSectionAll('pillars', keys)}
                emptyText="ยังไม่มีตัวเลือกแกนเนื้อหา"
            />
        </div>

        <div className="border-t border-slate-100 pt-4">
            <DnaSection
                title="หมวดหมู่ (Category)"
                icon={Tag}
                items={categoryItems}
                selectedValues={selectedCategories}
                onToggle={onToggleCategory}
                onToggleAll={(keys) => onToggleSectionAll('categories', keys)}
                emptyText="ยังไม่มีตัวเลือกหมวดหมู่"
            />
        </div>
    </div>
);

export default StockDnaTab;
