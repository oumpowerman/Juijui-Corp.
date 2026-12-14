import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export interface FilterOption {
    key: string;
    label: string;
    subLabel?: string;
    icon?: string | React.ReactNode;
}

type FilterDropdownProps = {
    label: string;
    options: FilterOption[];
    icon?: React.ReactNode;
    activeColorClass?: string; // e.g., 'bg-pink-50 border-pink-200 text-pink-700'
    placeholder?: string;
    showAllOption?: boolean;
    clearable?: boolean;
    searchable?: boolean;
    usePortal?: boolean;
    portalZIndexClass?: string;
    disabled?: boolean;
    theme?: 'light' | 'dark';
    align?: 'left' | 'center' | 'right';
    hasError?: boolean;
    size?: 'sm' | 'md';
    accent?: 'indigo' | 'pastel';
    panelWidthClass?: string;
    buttonClassName?: string;
    footer?: React.ReactNode;
} & (
    | { multiSelect?: false; value: string; onChange: (value: string) => void }
    | { multiSelect: true; value: string[]; onChange: (value: string[]) => void }
);

interface PortalCoords {
    top: number;
    left: number;
    minWidth: number;
    openUpward: boolean;
}

const FilterDropdown: React.FC<FilterDropdownProps> = (props) => {
    const {
        label,
        options,
        icon,
        activeColorClass = 'bg-indigo-50 border-indigo-200 text-indigo-700',
        showAllOption = true,
        clearable = true,
        searchable = true,
        usePortal = false,
        portalZIndexClass = 'z-[70]',
        multiSelect = false,
        disabled = false,
        theme = 'light',
        align = 'left',
        hasError = false,
        size = 'md',
        accent = 'indigo',
        panelWidthClass = 'w-auto sm:w-72',
        buttonClassName = '',
        footer,
    } = props;

    const value = props.value;
    const onChange = props.onChange;

    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [portalCoords, setPortalCoords] = useState<PortalCoords | null>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const portalRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const isDark = theme === 'dark';
    const isPastel = accent === 'pastel' && !isDark;
    const isCompact = size === 'sm';
    const isMulti = Array.isArray(value);
    const isActive = isMulti ? value.length > 0 : value !== 'ALL' && value !== '';

    const defaultActiveColor = isDark
        ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-400 shadow-[0_0_15px_rgba(99,102,241,0.25)] ring-1 ring-indigo-500/30'
        : isPastel
          ? 'bg-pink-100/90 border-pink-300 text-rose-950'
          : 'bg-indigo-50 border-indigo-200 text-indigo-700 shadow-[0_0_15px_rgba(79,70,229,0.15)]';

    const resolvedActiveColor =
        activeColorClass !== 'bg-indigo-50 border-indigo-200 text-indigo-700'
            ? activeColorClass
            : defaultActiveColor;

    const selectedOptions = isMulti
        ? options.filter((opt) => (value as string[]).includes(opt.key))
        : options.find((opt) => opt.key === value);

    const q = searchQuery.trim().toLowerCase();
    const filteredOptions = !q
        ? options
        : options.filter(
              (opt) =>
                  opt.label.toLowerCase().includes(q) ||
                  (opt.subLabel || '').toLowerCase().includes(q)
          );

    const handleSelect = (key: string) => {
        if (multiSelect && props.multiSelect) {
            const currentValues = Array.isArray(value) ? value : [];
            const newValues = currentValues.includes(key)
                ? currentValues.filter((v) => v !== key)
                : [...currentValues, key];
            (onChange as (v: string[]) => void)(newValues);
        } else {
            (onChange as (v: string) => void)(key);
            setIsOpen(false);
        }
    };

    const handleSelectAll = () => {
        if (multiSelect && props.multiSelect) {
            const visibleKeys = filteredOptions.map((opt) => opt.key);
            const currentValues = Array.isArray(value) ? value : [];
            const merged = Array.from(new Set([...currentValues, ...visibleKeys]));
            (onChange as (v: string[]) => void)(merged);
        }
    };

    const handleClearAll = () => {
        if (multiSelect && props.multiSelect) {
            (onChange as (v: string[]) => void)([]);
        } else {
            (onChange as (v: string) => void)('ALL');
        }
    };

    const updatePortalPosition = useCallback(() => {
        if (!usePortal || !triggerRef.current || typeof window === 'undefined') return;
        const rect = triggerRef.current.getBoundingClientRect();
        const estimatedMenuHeight = searchable ? 340 : 280;
        const spaceBelow = window.innerHeight - rect.bottom;
        const spaceAbove = rect.top;
        const openUpward = spaceBelow < Math.min(280, estimatedMenuHeight) && spaceAbove > spaceBelow;
        const minWidth = Math.max(rect.width, 220);
        const maxLeft = Math.max(8, window.innerWidth - minWidth - 8);
        const rawLeft = align === 'right' ? rect.right - minWidth : rect.left;
        const left = Math.min(Math.max(8, rawLeft), maxLeft);
        const top = openUpward ? Math.max(8, rect.top - 8) : Math.min(window.innerHeight - 16, rect.bottom + 8);

        setPortalCoords({
            top,
            left,
            minWidth,
            openUpward,
        });
    }, [usePortal, align, searchable]);

    useLayoutEffect(() => {
        if (isOpen && usePortal) {
            updatePortalPosition();
        }
    }, [isOpen, usePortal, updatePortalPosition]);

    useEffect(() => {
        if (!isOpen) return;

        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;
            const insideDropdown = dropdownRef.current?.contains(target) ?? false;
            const insidePortal = portalRef.current?.contains(target) ?? false;
            if (!insideDropdown && !insidePortal) {
                setIsOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        window.addEventListener('keydown', handleKeyDown, true);

        if (usePortal) {
            window.addEventListener('resize', updatePortalPosition);
            window.addEventListener('scroll', updatePortalPosition, true);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('keydown', handleKeyDown, true);
            if (usePortal) {
                window.removeEventListener('resize', updatePortalPosition);
                window.removeEventListener('scroll', updatePortalPosition, true);
            }
        };
    }, [isOpen, usePortal, updatePortalPosition]);

    useEffect(() => {
        if (isOpen && searchable && inputRef.current) {
            const timer = setTimeout(() => inputRef.current?.focus(), 40);
            return () => clearTimeout(timer);
        } else if (!isOpen) {
            setSearchQuery('');
        }
    }, [isOpen, searchable]);

    const getDisplayLabel = () => {
        if (!isActive) return label;
        if (multiSelect && Array.isArray(value)) {
            if (options.length > 0 && value.length === options.length) {
                return `${label} (ทั้งหมด)`;
            }
            if (value.length > 1) return `${label} (${value.length})`;
            return options.find((opt) => opt.key === value[0])?.label || `${label} (${value.length})`;
        }
        return (selectedOptions as FilterOption)?.label || label;
    };

    const buttonPaddingClass = isCompact
        ? 'min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold gap-1.5'
        : 'px-5 py-3.5 rounded-2xl text-sm font-bold gap-2';

    const idleButtonClass = isDark
        ? 'bg-slate-900/60 border-white/10 text-gray-300 hover:bg-slate-800/60 hover:border-white/20 shadow-lg'
        : isPastel
          ? 'bg-white/95 border-pink-200/75 text-slate-700 hover:bg-rose-50/70'
          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300 shadow-sm';

    const panelChromeClass = isDark
        ? 'bg-slate-950/95 border-white/10 text-white rounded-[2rem] shadow-[0_20px_50px_rgba(0,0,0,0.3)] p-3'
        : isPastel
          ? 'bg-white border-pink-200/85 text-slate-700 rounded-2xl shadow-xl p-2.5'
          : 'bg-white/95 border-slate-100 text-slate-600 rounded-[2rem] shadow-[0_20px_50px_rgba(0,0,0,0.2)] p-3';

    const panelAlignmentClass =
        align === 'right'
            ? 'right-0 origin-top-right'
            : align === 'center'
              ? 'left-1/2 -translate-x-1/2 origin-top'
              : 'left-0 origin-top-left';

    const renderPanelContent = () => (
        <>
            {/* Search Bar */}
            {searchable && (
                <div className="relative mb-2 group">
                    <Search
                        className={`absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none ${
                            isDark
                                ? 'text-gray-500'
                                : isPastel
                                  ? 'text-rose-400'
                                  : 'text-slate-400'
                        }`}
                    />
                    <input
                        ref={inputRef}
                        type="text"
                        placeholder="ค้นหา..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className={`w-full pl-8 pr-8 py-2 rounded-xl text-xs font-medium outline-none ${
                            isDark
                                ? 'bg-black/40 text-white placeholder:text-gray-600 focus:ring-2 focus:ring-indigo-500/20'
                                : isPastel
                                  ? 'bg-rose-50/40 border border-pink-200/80 text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-violet-400'
                                  : 'bg-slate-50 text-slate-600 placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500/10'
                        }`}
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="ล้างคำค้นหา"
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-rose-600 rounded"
                        >
                            <X className="w-3 h-3" />
                        </button>
                    )}
                </div>
            )}

            <div
                className={`text-[11px] font-semibold px-2.5 py-1.5 mb-1.5 rounded-lg flex justify-between items-center tabular-nums ${
                    isDark
                        ? 'bg-black/20 text-gray-400'
                        : isPastel
                          ? 'bg-gradient-to-r from-rose-50/80 via-white to-sky-50/80 text-slate-500'
                          : 'bg-slate-50/70 text-slate-400'
                }`}
            >
                <span className="truncate">{label}</span>
                <span className="text-[10px] opacity-80 shrink-0">{filteredOptions.length} รายการ</span>
            </div>
        </>
    );

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                ref={triggerRef}
                type="button"
                onClick={() => !disabled && setIsOpen((prev) => !prev)}
                disabled={disabled}
                aria-expanded={isOpen}
                aria-haspopup="listbox"
                title={getDisplayLabel()}
                className={`flex items-center justify-between border transition-colors ${buttonPaddingClass} ${buttonClassName || 'w-full'} ${
                    disabled
                        ? isDark
                            ? 'bg-slate-950/20 border-white/5 text-slate-700 pointer-events-none'
                            : 'bg-slate-50 border-slate-100 text-slate-300 pointer-events-none cursor-not-allowed'
                        : isActive
                          ? resolvedActiveColor
                          : hasError
                            ? isDark
                                ? 'bg-red-950/20 border-red-500/50 text-red-300'
                                : 'bg-red-50/50 border-red-200 text-red-900'
                            : idleButtonClass
                }`}
            >
                <div className="flex items-center gap-1.5 min-w-0 truncate">
                    {icon && (
                        <span
                            className={`shrink-0 ${
                                isActive
                                    ? isDark
                                        ? 'text-indigo-400'
                                        : isPastel
                                          ? 'text-rose-600'
                                          : 'text-indigo-600'
                                    : isDark
                                      ? 'text-slate-500'
                                      : isPastel
                                        ? 'text-rose-500'
                                        : 'text-slate-400'
                            }`}
                        >
                            {icon}
                        </span>
                    )}
                    <span className="truncate tracking-tight">{getDisplayLabel()}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                    {isActive && clearable && (
                        <span
                            role="button"
                            tabIndex={0}
                            aria-label={`ล้างตัวกรอง ${label}`}
                            onClick={(e) => {
                                e.stopPropagation();
                                handleClearAll();
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleClearAll();
                                }
                            }}
                            className={`p-0.5 rounded-full transition-colors ${
                                isDark
                                    ? 'hover:bg-white/10'
                                    : isPastel
                                      ? 'hover:bg-rose-200/60 text-rose-500'
                                      : 'hover:bg-black/5'
                            }`}
                        >
                            <X className="w-3 h-3" />
                        </span>
                    )}
                    <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                        } ${
                            isActive
                                ? isDark
                                    ? 'text-indigo-400'
                                    : isPastel
                                      ? 'text-rose-700'
                                      : 'text-indigo-500'
                                : isDark
                                  ? 'text-gray-500'
                                  : 'text-slate-400'
                        }`}
                    />
                </div>
            </button>

            {(() => {
                const panelNode = (
                    <AnimatePresence>
                        {isOpen && (
                            <motion.div
                                ref={portalRef}
                                data-filter-dropdown-portal={usePortal ? 'true' : undefined}
                                initial={{ opacity: 0, y: portalCoords?.openUpward ? -6 : 6, scale: 0.98 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: portalCoords?.openUpward ? -4 : 4, scale: 0.98 }}
                                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] as const }}
                                style={
                                    usePortal && portalCoords
                                        ? {
                                              position: 'fixed',
                                              top: portalCoords.top,
                                              left: portalCoords.left,
                                              minWidth: portalCoords.minWidth,
                                              transform: portalCoords.openUpward ? 'translateY(-100%)' : undefined,
                                          }
                                        : undefined
                                }
                                onClick={(e) => e.stopPropagation()}
                                className={
                                    usePortal
                                        ? `fixed ${portalZIndexClass} ${panelWidthClass} max-w-[92vw] backdrop-blur-xl overflow-hidden border ${panelChromeClass}`
                                        : `absolute top-full mt-2 ${panelWidthClass} max-w-[90vw] backdrop-blur-xl z-40 overflow-hidden border ${panelAlignmentClass} ${panelChromeClass}`
                                }
                            >
                                {renderPanelContent()}

                        {multiSelect && (
                            <div className="flex gap-1.5 mb-2">
                                <button
                                    type="button"
                                    onClick={handleSelectAll}
                                    className={`flex-1 py-1.5 text-[11px] font-semibold rounded-lg transition-colors ${
                                        isDark
                                            ? 'text-indigo-400 bg-indigo-950/50 hover:bg-indigo-900/50'
                                            : isPastel
                                              ? 'text-violet-700 bg-violet-50 hover:bg-violet-100'
                                              : 'text-indigo-600 bg-indigo-50 hover:bg-indigo-100'
                                    }`}
                                >
                                    เลือกทั้งหมด
                                </button>
                                <button
                                    type="button"
                                    onClick={handleClearAll}
                                    className={`flex-1 py-1.5 text-[11px] font-semibold rounded-lg transition-colors ${
                                        isDark
                                            ? 'text-gray-400 bg-white/5 hover:bg-white/10'
                                            : isPastel
                                              ? 'text-rose-600 bg-rose-50/80 hover:bg-rose-100/80'
                                              : 'text-slate-500 bg-slate-50 hover:bg-slate-100'
                                    }`}
                                >
                                    ล้างทั้งหมด
                                </button>
                            </div>
                        )}

                        <div className="max-h-[260px] overflow-y-auto overscroll-contain ultra-slim-scroll space-y-1 pr-1">
                            {!multiSelect && searchQuery === '' && showAllOption && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        (onChange as (v: string) => void)('ALL');
                                        setIsOpen(false);
                                    }}
                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition-colors group ${
                                        value === 'ALL'
                                            ? isPastel
                                                ? 'bg-pink-100/90 text-rose-950 font-semibold'
                                                : 'bg-indigo-600 text-white font-bold'
                                            : isDark
                                              ? 'hover:bg-white/5 text-gray-400'
                                              : 'hover:bg-rose-50/50 text-slate-600'
                                    }`}
                                >
                                    <span className="text-xs">ทั้งหมด</span>
                                    {value === 'ALL' && <Check className="w-3.5 h-3.5" />}
                                </button>
                            )}

                            {filteredOptions.map((opt) => {
                                const isSelected = multiSelect
                                    ? Array.isArray(value) && value.includes(opt.key)
                                    : value === opt.key;

                                const rowClass = isSelected
                                    ? isPastel
                                        ? 'bg-rose-50/95 border border-pink-200/90 text-rose-950 font-semibold'
                                        : 'bg-indigo-600 text-white font-bold border border-transparent'
                                    : isDark
                                      ? 'hover:bg-white/5 text-gray-300 border border-transparent'
                                      : isPastel
                                        ? 'hover:bg-rose-50/50 text-slate-700 border border-transparent'
                                        : 'hover:bg-slate-50 text-slate-600 border border-transparent';

                                return (
                                    <button
                                        type="button"
                                        key={opt.key}
                                        onClick={() => handleSelect(opt.key)}
                                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl transition-colors text-left group ${rowClass}`}
                                    >
                                        <div className="flex items-center gap-2 min-w-0 flex-1">
                                            {opt.icon ? (
                                                <span className="shrink-0 flex items-center justify-center">
                                                    {opt.icon}
                                                </span>
                                            ) : (
                                                <span
                                                    className={`w-2 h-2 rounded-full shrink-0 ${
                                                        isSelected
                                                            ? isPastel
                                                                ? 'bg-rose-400'
                                                                : 'bg-white'
                                                            : isDark
                                                              ? 'bg-gray-700'
                                                              : 'bg-slate-300'
                                                    }`}
                                                />
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <div className="text-xs leading-snug truncate">
                                                    {opt.label}
                                                </div>
                                                {opt.subLabel && (
                                                    <div
                                                        className={`text-[10px] truncate tabular-nums ${
                                                            isSelected && !isPastel
                                                                ? 'text-white/80'
                                                                : 'text-slate-400'
                                                        }`}
                                                    >
                                                        {opt.subLabel}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {multiSelect ? (
                                            <span
                                                className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                                    isSelected
                                                        ? isPastel
                                                            ? 'bg-pink-400 border-pink-400 text-white'
                                                            : 'bg-white text-indigo-600 border-white'
                                                        : isDark
                                                          ? 'border-white/20 bg-transparent'
                                                          : 'border-pink-200 bg-white'
                                                }`}
                                            >
                                                {isSelected && <Check className="w-3 h-3 stroke-[2.75]" />}
                                            </span>
                                        ) : (
                                            isSelected && <Check className="w-3.5 h-3.5 shrink-0" />
                                        )}
                                    </button>
                                );
                            })}

                            {filteredOptions.length === 0 && (
                                <div className="py-6 text-center">
                                    <Search className="w-6 h-6 mx-auto text-rose-200 mb-1.5" />
                                    <p className="text-xs font-medium text-slate-400">
                                        ไม่พบข้อมูลที่ค้นหา
                                    </p>
                                </div>
                            )}
                        </div>

                        {footer && (
                            <div
                                className={`mt-2 pt-2 border-t ${
                                    isDark
                                        ? 'border-white/10'
                                        : isPastel
                                          ? 'border-pink-100/80'
                                          : 'border-slate-100'
                                }`}
                            >
                                {footer}
                            </div>
                        )}
                            </motion.div>
                        )}
                    </AnimatePresence>
                );

                if (usePortal && typeof document !== 'undefined') {
                    return createPortal(panelNode, document.body);
                }
                return panelNode;
            })()}
        </div>
    );
};

export default FilterDropdown;
