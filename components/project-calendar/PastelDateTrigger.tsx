import React, { useMemo, useState } from 'react';
import { CalendarDays, X } from 'lucide-react';
import { format, parseISO, isValid } from 'date-fns';
import DatePickerModal, { formatDisplayDate } from '../ui/DatePickerModal';

interface PastelDateTriggerProps {
    value: string;
    onChange: (dateKey: string) => void;
    placeholder?: string;
    title?: string;
    subtitle?: string;
    minDateStr?: string;
    maxDateStr?: string;
    clearable?: boolean;
    disabled?: boolean;
    hasError?: boolean;
    className?: string;
    ariaLabel?: string;
}

const parseDateKey = (dateStr?: string): Date | undefined => {
    if (!dateStr) return undefined;
    const parsed = parseISO(dateStr);
    return isValid(parsed) ? parsed : undefined;
};

export const PastelDateTrigger: React.FC<PastelDateTriggerProps> = ({
    value,
    onChange,
    placeholder = 'เลือกวันที่',
    title,
    subtitle,
    minDateStr,
    maxDateStr,
    clearable = true,
    disabled = false,
    hasError = false,
    className = '',
    ariaLabel,
}) => {
    const [isOpen, setIsOpen] = useState(false);

    const selectedDate = useMemo(() => parseDateKey(value), [value]);
    const minDate = useMemo(() => parseDateKey(minDateStr), [minDateStr]);
    const maxDate = useMemo(() => parseDateKey(maxDateStr), [maxDateStr]);

    const displayLabel = value ? formatDisplayDate(value) : placeholder;

    return (
        <>
            <button
                type="button"
                disabled={disabled}
                onClick={() => !disabled && setIsOpen(true)}
                aria-label={ariaLabel || placeholder}
                className={`w-full min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                    disabled
                        ? 'bg-slate-50 border-slate-100 text-slate-300 cursor-not-allowed'
                        : hasError
                          ? 'bg-rose-50/70 border-rose-300 text-rose-800 hover:bg-rose-50'
                          : value
                            ? 'bg-white border-pink-200/85 text-slate-800 hover:bg-rose-50/60'
                            : 'bg-rose-50/35 border-pink-200/75 text-slate-400 hover:bg-rose-50/60 hover:text-slate-600'
                } ${className}`}
            >
                <span className="flex items-center gap-2 min-w-0">
                    <CalendarDays
                        className={`w-3.5 h-3.5 shrink-0 ${
                            value ? 'text-rose-500' : 'text-slate-400'
                        }`}
                    />
                    <span className="truncate tabular-nums">{displayLabel}</span>
                </span>

                {clearable && value && !disabled && (
                    <span
                        role="button"
                        tabIndex={0}
                        aria-label="ล้างวันที่"
                        onClick={(e) => {
                            e.stopPropagation();
                            onChange('');
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                onChange('');
                            }
                        }}
                        className="p-0.5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-100/70 transition-colors shrink-0"
                    >
                        <X className="w-3 h-3" />
                    </span>
                )}
            </button>

            <DatePickerModal
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                selectedDate={selectedDate}
                minDate={minDate}
                maxDate={maxDate}
                accent="pastel"
                title={title || placeholder}
                subtitle={subtitle}
                onSelect={(date) => {
                    onChange(format(date, 'yyyy-MM-dd'));
                    setIsOpen(false);
                }}
            />
        </>
    );
};

export default PastelDateTrigger;
