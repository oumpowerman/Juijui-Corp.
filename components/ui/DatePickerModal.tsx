import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, Calendar, Info } from 'lucide-react';
import { useMasterData } from '../../hooks/useMasterData';
import { useUserSession } from '../../context/UserSessionContext';
import { format, startOfDay, isBefore, isAfter, isSameDay } from 'date-fns';
import FilterDropdown, { type FilterOption } from '../common/FilterDropdown';

interface DatePickerModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (date: Date) => void;
    selectedDate?: Date;
    minDate?: Date;
    maxDate?: Date;
    accent?: 'indigo' | 'pastel';
    title?: string;
    subtitle?: string;
}

export const DATE_PICKER_LOCALE: 'th' | 'en' = 'th';

const MONTHS_TH = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

const MONTHS_EN = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];

const MONTHS_SHORT_TH = [
    'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
    'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

const MONTHS_SHORT_EN = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const WEEKDAYS_TH = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const WEEKDAYS_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export const formatDisplayDate = (dateStr: string | Date | undefined): string => {
    if (!dateStr) return DATE_PICKER_LOCALE === 'th' ? 'เลือกวันที่' : 'Select Date';

    let date: Date;
    if (typeof dateStr === 'string') {
        const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) {
            const year = parseInt(match[1], 10);
            const month = parseInt(match[2], 10) - 1;
            const day = parseInt(match[3], 10);
            date = new Date(year, month, day);
        } else {
            date = new Date(dateStr);
        }
    } else {
        date = dateStr;
    }

    if (isNaN(date.getTime())) return String(dateStr);
    const day = date.getDate();
    if (DATE_PICKER_LOCALE === 'th') {
        return `${day} ${MONTHS_SHORT_TH[date.getMonth()]} ${date.getFullYear() + 543}`;
    } else {
        return `${day} ${MONTHS_SHORT_EN[date.getMonth()]} ${date.getFullYear()}`;
    }
};

const THAI_MONTHS = DATE_PICKER_LOCALE === 'th' ? MONTHS_TH : MONTHS_EN;
const WEEKDAYS = DATE_PICKER_LOCALE === 'th' ? WEEKDAYS_TH : WEEKDAYS_EN;

const DatePickerModal: React.FC<DatePickerModalProps> = ({
    isOpen,
    onClose,
    onSelect,
    selectedDate,
    minDate,
    maxDate,
    accent = 'indigo',
    title,
    subtitle,
}) => {
    const [viewDate, setViewDate] = useState<Date>(() => selectedDate || new Date());
    const [hoveredDay, setHoveredDay] = useState<{ date: Date; info: string } | null>(null);

    const { annualHolidays, calendarExceptions } = useMasterData();
    const { currentUserProfile } = useUserSession();

    const isPastel = accent === 'pastel';

    const exceptionsMap = useMemo(() => {
        const map = new Map<string, NonNullable<typeof calendarExceptions>[number]>();
        if (calendarExceptions) {
            for (const item of calendarExceptions) {
                map.set(item.date, item);
            }
        }
        return map;
    }, [calendarExceptions]);

    const annualHolidaysMap = useMemo(() => {
        const map = new Map<string, NonNullable<typeof annualHolidays>[number]>();
        if (annualHolidays) {
            for (const item of annualHolidays) {
                if (item.isActive) {
                    map.set(`${item.month}-${item.day}`, item);
                }
            }
        }
        return map;
    }, [annualHolidays]);

    useEffect(() => {
        if (isOpen) {
            setViewDate(selectedDate || new Date());
            setHoveredDay(null);
        }
    }, [isOpen, selectedDate]);

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    const viewYear = viewDate.getFullYear();
    const viewMonth = viewDate.getMonth();

    const daysInMonth = useMemo(() => {
        return new Date(viewYear, viewMonth + 1, 0).getDate();
    }, [viewYear, viewMonth]);

    const firstDayIndex = useMemo(() => {
        return new Date(viewYear, viewMonth, 1).getDay();
    }, [viewYear, viewMonth]);

    const yearsRange = useMemo(() => {
        const currentY = new Date().getFullYear();
        const yearsList: number[] = [];
        for (let i = currentY - 5; i <= currentY + 5; i++) {
            yearsList.push(i);
        }
        return yearsList;
    }, []);

    const monthOptions: FilterOption[] = useMemo(
        () =>
            THAI_MONTHS.map((m, index) => ({
                key: String(index),
                label: m,
            })),
        []
    );

    const yearOptions: FilterOption[] = useMemo(
        () =>
            yearsRange.map((y) => ({
                key: String(y),
                label: DATE_PICKER_LOCALE === 'th' ? `พ.ศ. ${y + 543}` : String(y),
            })),
        [yearsRange]
    );

    const handlePrevMonth = () => {
        setViewDate(new Date(viewYear, viewMonth - 1, 1));
    };

    const handleNextMonth = () => {
        setViewDate(new Date(viewYear, viewMonth + 1, 1));
    };

    const getDayInfo = (date: Date) => {
        const dateStr = format(date, 'yyyy-MM-dd');

        const exception = exceptionsMap.get(dateStr);
        if (exception) {
            if (exception.type === 'HOLIDAY') {
                return {
                    type: 'exception-holiday' as const,
                    color: 'bg-amber-50 text-amber-700 ring-1 ring-amber-300/30 hover:bg-amber-100',
                    badge: 'bg-amber-500',
                    label: exception.description || 'วันหยุดพิเศษ (จากระบบ)',
                    isWorking: false
                };
            } else if (exception.type === 'WORK_DAY') {
                return {
                    type: 'exception-work' as const,
                    color: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-300/30 hover:bg-emerald-100',
                    badge: 'bg-emerald-500',
                    label: exception.description || 'วันทำงานพิเศษ (จากระบบ)',
                    isWorking: true
                };
            }
        }

        const holiday = annualHolidaysMap.get(`${date.getMonth() + 1}-${date.getDate()}`);
        if (holiday) {
            return {
                type: 'annual-holiday' as const,
                color: 'bg-rose-50 text-rose-700 ring-1 ring-rose-300/30 hover:bg-rose-100',
                badge: 'bg-rose-500',
                label: holiday.name || 'วันหยุดประจำปี',
                isWorking: false
            };
        }

        const userWorkDays = currentUserProfile?.workDays || [1, 2, 3, 4, 5];
        const isWeeklyWorkday = userWorkDays.includes(date.getDay());
        if (!isWeeklyWorkday) {
            return {
                type: 'weekly-off' as const,
                color: isPastel ? 'bg-slate-50/70 text-slate-400 hover:bg-rose-50/50' : 'bg-gray-50 text-gray-400 hover:bg-gray-100',
                badge: 'bg-gray-400',
                label: 'วันหยุดประจำสัปดาห์',
                isWorking: false
            };
        }

        return {
            type: 'normal-work' as const,
            color: isPastel
                ? 'bg-white text-slate-700 hover:bg-rose-50/70 ring-1 ring-pink-100/70'
                : 'bg-white text-gray-700 hover:bg-gray-50 ring-1 ring-gray-100',
            badge: isPastel ? 'bg-pink-400' : 'bg-indigo-500',
            label: 'วันทำงานปกติ',
            isWorking: true
        };
    };

    const daysArray = useMemo(() => {
        const arr: Array<Date | null> = [];
        for (let i = 0; i < firstDayIndex; i++) {
            arr.push(null);
        }
        for (let i = 1; i <= daysInMonth; i++) {
            arr.push(new Date(viewYear, viewMonth, i));
        }
        return arr;
    }, [viewYear, viewMonth, daysInMonth, firstDayIndex]);

    const resolvedTitle = title || (DATE_PICKER_LOCALE === 'th' ? 'เลือกวันที่ต้องการ' : 'Select Date');
    const resolvedSubtitle =
        subtitle ||
        (DATE_PICKER_LOCALE === 'th' ? 'กรุณาเลือกวันที่ต้องการระบุ' : 'Please select the date to fill in the form');

    const modalContent = (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    id="date-picker-overlay"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className={`fixed inset-0 z-[13000] flex items-center justify-center p-4 backdrop-blur-[2px] ${
                        isPastel ? 'bg-rose-950/20' : 'bg-black/40'
                    }`}
                    onClick={onClose}
                >
                    <motion.div
                        id="date-picker-modal-card"
                        initial={{ opacity: 0, scale: 0.96, y: 12 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.97, y: 10 }}
                        transition={{ type: 'spring', damping: 30, stiffness: 320 }}
                        className={`bg-white w-full max-w-md overflow-hidden flex flex-col max-h-[90dvh] border shadow-2xl ${
                            isPastel
                                ? 'rounded-3xl border-pink-200/80'
                                : 'rounded-[2.5rem] border-gray-100'
                        }`}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div
                            className={`px-5 py-4 border-b flex justify-between items-center shrink-0 ${
                                isPastel
                                    ? 'bg-gradient-to-r from-rose-50/95 via-sky-50/75 to-violet-50/95 border-pink-100/90'
                                    : 'border-gray-100 bg-gray-50/50'
                            }`}
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                <div
                                    className={`p-2.5 rounded-2xl shrink-0 ${
                                        isPastel
                                            ? 'bg-white text-rose-500 border border-pink-100'
                                            : 'bg-indigo-50 text-indigo-600'
                                    }`}
                                >
                                    <Calendar className="w-5 h-5" />
                                </div>
                                <div className="min-w-0">
                                    <h3 className="text-base sm:text-lg font-bold text-slate-800 truncate">
                                        {resolvedTitle}
                                    </h3>
                                    <p className="text-xs text-slate-500 truncate">
                                        {resolvedSubtitle}
                                    </p>
                                </div>
                            </div>
                            <button
                                id="close-date-picker"
                                type="button"
                                onClick={onClose}
                                aria-label="ปิดหน้าต่างเลือกวันที่"
                                className={`p-2 rounded-xl transition-colors shrink-0 ${
                                    isPastel
                                        ? 'text-slate-500 hover:text-rose-700 hover:bg-white/80'
                                        : 'hover:bg-gray-200 text-gray-400'
                                }`}
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Controls (Month/Year selectors) */}
                        <div
                            className={`px-4 sm:px-5 py-3 border-b flex items-center justify-between gap-2 bg-white shrink-0 ${
                                isPastel ? 'border-pink-100/80' : 'border-gray-100'
                            }`}
                        >
                            <button
                                id="prev-month-btn"
                                type="button"
                                onClick={handlePrevMonth}
                                aria-label="เดือนก่อนหน้า"
                                className={`p-2 rounded-xl border transition-colors ${
                                    isPastel
                                        ? 'border-pink-200/80 text-slate-600 hover:bg-rose-50 hover:text-rose-700'
                                        : 'border-gray-100 text-gray-600 hover:bg-gray-100'
                                }`}
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>

                            <div className="flex items-center gap-2 min-w-0 flex-1 justify-center">
                                <FilterDropdown
                                    label="เดือน"
                                    value={String(viewMonth)}
                                    onChange={(val) => setViewDate(new Date(viewYear, parseInt(val, 10), 1))}
                                    options={monthOptions}
                                    showAllOption={false}
                                    clearable={false}
                                    searchable={false}
                                    usePortal
                                    portalZIndexClass="z-[13020]"
                                    size="sm"
                                    accent={isPastel ? 'pastel' : 'indigo'}
                                    panelWidthClass="w-48"
                                    buttonClassName="min-w-[116px]"
                                />
                                <FilterDropdown
                                    label="ปี"
                                    value={String(viewYear)}
                                    onChange={(val) => setViewDate(new Date(parseInt(val, 10), viewMonth, 1))}
                                    options={yearOptions}
                                    showAllOption={false}
                                    clearable={false}
                                    searchable={false}
                                    usePortal
                                    portalZIndexClass="z-[13020]"
                                    size="sm"
                                    accent={isPastel ? 'pastel' : 'indigo'}
                                    panelWidthClass="w-40"
                                    buttonClassName="min-w-[100px] tabular-nums"
                                />
                            </div>

                            <button
                                id="next-month-btn"
                                type="button"
                                onClick={handleNextMonth}
                                aria-label="เดือนถัดไป"
                                className={`p-2 rounded-xl border transition-colors ${
                                    isPastel
                                        ? 'border-pink-200/80 text-slate-600 hover:bg-rose-50 hover:text-rose-700'
                                        : 'border-gray-100 text-gray-600 hover:bg-gray-100'
                                }`}
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Calendar Body (Grid) */}
                        <div className="p-4 sm:p-5 overflow-y-auto ultra-slim-scroll flex-1">
                            {/* Days of week header */}
                            <div className="grid grid-cols-7 gap-1 text-center mb-2">
                                {WEEKDAYS.map((day, idx) => (
                                    <div
                                        key={idx}
                                        className={`text-xs font-bold py-1.5 ${
                                            idx === 0
                                                ? 'text-rose-500'
                                                : idx === 6
                                                  ? isPastel
                                                      ? 'text-violet-500'
                                                      : 'text-indigo-500'
                                                  : 'text-slate-400'
                                        }`}
                                    >
                                        {day}
                                    </div>
                                ))}
                            </div>

                            {/* Calendar Days */}
                            <div className="grid grid-cols-7 gap-1.5 tabular-nums">
                                {daysArray.map((date, index) => {
                                    if (!date) {
                                        return <div key={`empty-${index}`} className="aspect-square" />;
                                    }

                                    const startOfDate = startOfDay(date);
                                    const isSelected = selectedDate ? isSameDay(startOfDate, startOfDay(selectedDate)) : false;

                                    const isTooEarly = minDate ? isBefore(startOfDate, startOfDay(minDate)) : false;
                                    const isTooLate = maxDate ? isAfter(startOfDate, startOfDay(maxDate)) : false;
                                    const isDisabled = isTooEarly || isTooLate;

                                    const dayInfo = getDayInfo(date);

                                    const selectedClass = isPastel
                                        ? 'bg-pink-500 text-white shadow-md shadow-pink-200 ring-2 ring-pink-300 ring-offset-2 z-10'
                                        : 'bg-indigo-600 text-white shadow-lg shadow-indigo-200 ring-2 ring-indigo-500 ring-offset-2 z-10';

                                    return (
                                        <button
                                            key={`day-${date.getDate()}`}
                                            id={`day-${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`}
                                            type="button"
                                            disabled={isDisabled}
                                            onClick={() => {
                                                const dateToSelect = new Date(date);
                                                dateToSelect.toISOString = () => {
                                                    const y = dateToSelect.getFullYear();
                                                    const m = String(dateToSelect.getMonth() + 1).padStart(2, '0');
                                                    const d = String(dateToSelect.getDate()).padStart(2, '0');
                                                    return `${y}-${m}-${d}T00:00:00.000Z`;
                                                };
                                                dateToSelect.toJSON = () => {
                                                    return dateToSelect.toISOString();
                                                };
                                                onSelect(dateToSelect);
                                                onClose();
                                            }}
                                            onMouseEnter={() => {
                                                setHoveredDay({
                                                    date,
                                                    info: dayInfo.label
                                                });
                                            }}
                                            onMouseLeave={() => {
                                                setHoveredDay(null);
                                            }}
                                            className={`relative aspect-square rounded-2xl flex flex-col items-center justify-center text-sm font-bold transition-colors ${
                                                isDisabled
                                                    ? 'bg-gray-50 text-gray-300 opacity-40 cursor-not-allowed border-dashed border border-gray-100'
                                                    : isSelected
                                                      ? selectedClass
                                                      : dayInfo.color
                                            }`}
                                        >
                                            <span>{date.getDate()}</span>
                                            {!isDisabled && !isSelected && (
                                                <div className={`w-1.5 h-1.5 rounded-full mt-0.5 ${dayInfo.badge}`} />
                                            )}
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Live Status indicator on hover / selected */}
                            <div
                                className={`mt-4 p-3.5 rounded-2xl border flex items-start gap-2.5 min-h-[4rem] ${
                                    isPastel
                                        ? 'bg-rose-50/45 border-pink-100/80'
                                        : 'bg-gray-50 border-gray-100'
                                }`}
                            >
                                <Info className={`w-4 h-4 shrink-0 mt-0.5 ${isPastel ? 'text-rose-500' : 'text-indigo-500'}`} />
                                <div className="text-xs text-slate-600 leading-relaxed min-w-0">
                                    {hoveredDay ? (
                                        <div>
                                            <p className="font-bold text-slate-800 tabular-nums">
                                                {hoveredDay.date.getDate()} {THAI_MONTHS[hoveredDay.date.getMonth()]}{' '}
                                                {DATE_PICKER_LOCALE === 'th' ? `พ.ศ. ${hoveredDay.date.getFullYear() + 543}` : hoveredDay.date.getFullYear()}
                                            </p>
                                            <p className="mt-0.5 text-slate-500">{hoveredDay.info}</p>
                                        </div>
                                    ) : selectedDate ? (
                                        <div>
                                            <p className="font-bold text-slate-800">
                                                {DATE_PICKER_LOCALE === 'th' ? 'วันที่เลือกไว้' : 'Selected Date'}
                                            </p>
                                            <p className="mt-0.5 tabular-nums">
                                                {selectedDate.getDate()} {THAI_MONTHS[selectedDate.getMonth()]}{' '}
                                                {DATE_PICKER_LOCALE === 'th' ? `พ.ศ. ${selectedDate.getFullYear() + 543}` : selectedDate.getFullYear()} ({getDayInfo(selectedDate).label})
                                            </p>
                                        </div>
                                    ) : (
                                        <p className="text-slate-400 mt-0.5">
                                            {DATE_PICKER_LOCALE === 'th'
                                                ? 'ชี้ที่วันที่ใด ๆ บนปฏิทินเพื่อดูคำอธิบายวันทำงาน/วันหยุด'
                                                : 'Hover over any date to see work/holiday information'}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Legend of Day Types */}
                        <div
                            className={`px-5 py-3.5 border-t shrink-0 ${
                                isPastel
                                    ? 'bg-gradient-to-r from-rose-50/45 via-white to-violet-50/45 border-pink-100/80'
                                    : 'bg-gray-50 border-gray-100'
                            }`}
                        >
                            <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                                {DATE_PICKER_LOCALE === 'th' ? 'คำอธิบายสีปฏิทิน' : 'Calendar Legend'}
                            </h4>
                            <div className="grid grid-cols-2 gap-1.5 text-[11px] font-medium text-slate-500">
                                <div className="flex items-center gap-2">
                                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block shrink-0" />
                                    <span>{DATE_PICKER_LOCALE === 'th' ? 'วันหยุดประจำปี' : 'Annual Holiday'}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block shrink-0" />
                                    <span>{DATE_PICKER_LOCALE === 'th' ? 'วันหยุดพิเศษ' : 'Special Holiday'}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block shrink-0" />
                                    <span>{DATE_PICKER_LOCALE === 'th' ? 'วันทำงานพิเศษ' : 'Special Workday'}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="w-2.5 h-2.5 rounded-full bg-gray-400 inline-block shrink-0" />
                                    <span>{DATE_PICKER_LOCALE === 'th' ? 'วันหยุดประจำสัปดาห์' : 'Weekly Off'}</span>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );

    return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
};

export default DatePickerModal;
