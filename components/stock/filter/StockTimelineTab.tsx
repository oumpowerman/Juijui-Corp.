import React from 'react';
import { motion } from 'framer-motion';
import { CalendarDays, Check, Clock, X } from 'lucide-react';
import { format } from 'date-fns';
import DatePickerModal, { formatDisplayDate } from '../../ui/DatePickerModal';
import { DatePresetKey, getPresetRange, parseLocalIsoDate } from './StockFilterTypes';

interface StockTimelineTabProps {
    shootDateStart: string;
    shootDateEnd: string;
    isStartOpen: boolean;
    isEndOpen: boolean;
    onOpenStart: (open: boolean) => void;
    onOpenEnd: (open: boolean) => void;
    onDateChange: (key: 'shootDateStart' | 'shootDateEnd', value: string) => void;
    onApplyPreset: (preset: DatePresetKey) => void;
    onClearTimeline: () => void;
}

const StockTimelineTab: React.FC<StockTimelineTabProps> = ({
    shootDateStart,
    shootDateEnd,
    isStartOpen,
    isEndOpen,
    onOpenStart,
    onOpenEnd,
    onDateChange,
    onApplyPreset,
    onClearTimeline
}) => {
    const hasDates = Boolean(shootDateStart || shootDateEnd);

    const presets: { id: DatePresetKey; label: string; range: { start: string; end: string }; preview: string }[] = [
        (() => {
            const range = getPresetRange('TODAY');
            return {
                id: 'TODAY',
                label: 'วันนี้',
                range,
                preview: formatDisplayDate(range.start)
            };
        })(),
        (() => {
            const range = getPresetRange('THIS_WEEK');
            return {
                id: 'THIS_WEEK',
                label: 'สัปดาห์นี้',
                range,
                preview: `${formatDisplayDate(range.start)} - ${formatDisplayDate(range.end)}`
            };
        })(),
        (() => {
            const range = getPresetRange('THIS_MONTH');
            return {
                id: 'THIS_MONTH',
                label: 'เดือนนี้',
                range,
                preview: `${formatDisplayDate(range.start)} - ${formatDisplayDate(range.end)}`
            };
        })()
    ];

    return (
        <div className="space-y-5">
            {/* 1. Active Range Summary Strip */}
            <div className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 ${
                hasDates
                    ? 'bg-indigo-50/70 border-indigo-200'
                    : 'bg-slate-50 border-slate-200/80'
            }`}>
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                        hasDates
                            ? 'bg-white border-indigo-200 text-indigo-600'
                            : 'bg-white border-slate-200 text-slate-400'
                    }`}>
                        <CalendarDays className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-medium text-slate-500">
                            ช่วงวันนัดถ่ายทำที่เลือก
                        </p>
                        <p className={`text-xs sm:text-sm font-bold truncate tabular-nums ${
                            hasDates ? 'text-indigo-950' : 'text-slate-600'
                        }`}>
                            {hasDates
                                ? `${shootDateStart ? formatDisplayDate(shootDateStart) : 'ไม่จำกัด'} — ${shootDateEnd ? formatDisplayDate(shootDateEnd) : 'ไม่จำกัด'}`
                                : 'ยังไม่ได้กำหนดช่วงเวลา'}
                        </p>
                    </div>
                </div>

                {hasDates && (
                    <button
                        type="button"
                        onClick={onClearTimeline}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 shrink-0 cursor-pointer transition-colors"
                    >
                        ล้างช่วงเวลา
                    </button>
                )}
            </div>

            {/* 2. Quick Presets Grid */}
            <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>เลือกช่วงเวลาด่วน</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {presets.map((preset) => {
                        const isPresetActive =
                            shootDateStart === preset.range.start && shootDateEnd === preset.range.end;
                        return (
                            <motion.button
                                key={preset.id}
                                type="button"
                                whileTap={{ scale: 0.98 }}
                                onClick={() => onApplyPreset(preset.id)}
                                className={`p-3 rounded-xl border text-left flex flex-col justify-between gap-1 cursor-pointer select-none ${
                                    isPresetActive
                                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                        : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2 w-full">
                                    <span className="text-xs font-bold">{preset.label}</span>
                                    {isPresetActive && <Check className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />}
                                </div>
                                <span className={`text-[11px] truncate tabular-nums ${
                                    isPresetActive ? 'text-indigo-100' : 'text-slate-400'
                                }`}>
                                    {preset.preview}
                                </span>
                            </motion.button>
                        );
                    })}
                </div>
            </div>

            {/* 3. Custom Start & End Date Pickers */}
            <div className="border-t border-slate-100 pt-4 space-y-2.5">
                <h4 className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>กำหนดวันเริ่มต้น - สิ้นสุดเอง</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                        <span className="text-[11px] font-medium text-slate-500">วันเริ่มต้น</span>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => onOpenStart(true)}
                                className={`flex-1 min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 text-left cursor-pointer transition-colors ${
                                    shootDateStart
                                        ? 'bg-indigo-50/70 border-indigo-200 text-indigo-900'
                                        : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-white hover:border-slate-300'
                                }`}
                            >
                                <CalendarDays className="w-4 h-4 text-slate-400 shrink-0" />
                                <span className="truncate tabular-nums">
                                    {formatDisplayDate(shootDateStart)}
                                </span>
                            </button>
                            {shootDateStart && (
                                <button
                                    type="button"
                                    onClick={() => onDateChange('shootDateStart', '')}
                                    aria-label="ล้างวันเริ่มต้น"
                                    className="w-10 h-[42px] rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="space-y-1">
                        <span className="text-[11px] font-medium text-slate-500">วันสิ้นสุด</span>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => onOpenEnd(true)}
                                className={`flex-1 min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 text-left cursor-pointer transition-colors ${
                                    shootDateEnd
                                        ? 'bg-indigo-50/70 border-indigo-200 text-indigo-900'
                                        : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-white hover:border-slate-300'
                                }`}
                            >
                                <CalendarDays className="w-4 h-4 text-slate-400 shrink-0" />
                                <span className="truncate tabular-nums">
                                    {formatDisplayDate(shootDateEnd)}
                                </span>
                            </button>
                            {shootDateEnd && (
                                <button
                                    type="button"
                                    onClick={() => onDateChange('shootDateEnd', '')}
                                    aria-label="ล้างวันสิ้นสุด"
                                    className="w-10 h-[42px] rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <DatePickerModal
                isOpen={isStartOpen}
                onClose={() => onOpenStart(false)}
                selectedDate={parseLocalIsoDate(shootDateStart)}
                onSelect={(date) => {
                    onDateChange('shootDateStart', date ? format(date, 'yyyy-MM-dd') : '');
                }}
            />

            <DatePickerModal
                isOpen={isEndOpen}
                onClose={() => onOpenEnd(false)}
                selectedDate={parseLocalIsoDate(shootDateEnd)}
                minDate={parseLocalIsoDate(shootDateStart)}
                onSelect={(date) => {
                    onDateChange('shootDateEnd', date ? format(date, 'yyyy-MM-dd') : '');
                }}
            />
        </div>
    );
};

export default StockTimelineTab;
