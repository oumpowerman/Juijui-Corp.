import React, { useState } from 'react';
import {
  Search,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Filter,
  Clock,
  CheckCircle2,
  Inbox,
  ArrowRight,
  Settings2,
  ChevronDown,
  ChevronUp,
  X
} from 'lucide-react';
import { format } from 'date-fns';
import { th } from 'date-fns/locale';
import { motion, AnimatePresence } from 'framer-motion';
import FilterDropdown from '../../common/FilterDropdown';
import CustomDatePicker from '../../common/CustomDatePicker';

interface HistoryFilterBarProps {
  filters: {
    startDate: Date;
    endDate: Date;
    status: string;
    search?: string;
  };
  tempSearch: string;
  onSearchChange: (val: string) => void;
  onApplySearch: () => void;
  onSetFilters: (filters: any) => void;
  onShiftMonth: (direction: number) => void;
  onSetPage: (page: number) => void;
  presets: { label: string; onClick: () => void }[];
}

const HistoryFilterBar: React.FC<HistoryFilterBarProps> = ({
  filters,
  tempSearch,
  onSearchChange,
  onApplySearch,
  onSetFilters,
  onShiftMonth,
  onSetPage,
  presets
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const statusOptions = [
    { key: 'TODO', label: 'ค้างงาน (TODO)', icon: <Inbox className="w-4 h-4" /> },
    { key: 'DOING', label: 'กำลังทำ (DOING)', icon: <Clock className="w-4 h-4" /> },
    { key: 'DONE', label: 'เสร็จสิ้น (DONE)', icon: <CheckCircle2 className="w-4 h-4" /> }
  ];

  const handleStartDateChange = (date: Date | null) => {
    if (!date) return;
    onSetFilters({ ...filters, startDate: date });
    onSetPage(0);
  };

  const handleEndDateChange = (date: Date | null) => {
    if (!date) return;
    onSetFilters({ ...filters, endDate: date });
    onSetPage(0);
  };

  return (
    <div className="border-b border-slate-200/80 bg-white/95 backdrop-blur-xl flex flex-col sticky top-0 z-20 overflow-visible shrink-0">
      {/* Slim Main Action Bar (~56px height) */}
      <div className="px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        {/* Search Input (h-10 uniform height) */}
        <div className="h-10 flex items-center gap-2 bg-slate-50/90 px-3.5 rounded-xl border border-slate-200/80 flex-1 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-500/15 focus-within:border-indigo-300 transition-all group">
          <Search className="w-4 h-4 text-slate-400 group-focus-within:text-indigo-500 shrink-0" />
          <input
            type="text"
            placeholder="หาชื่อสคริปต์หรือหัวข้อที่ทำไปแล้ว..."
            className="text-xs sm:text-sm bg-transparent outline-none w-full font-normal text-slate-700 placeholder:text-slate-400"
            value={tempSearch}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onApplySearch()}
          />
          {tempSearch && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => {
                  onSearchChange('');
                  onSetFilters({ ...filters, search: '' });
                  onSetPage(0);
                }}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-md"
                title="ล้างคำค้นหา"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onApplySearch}
                className="text-[10px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-2.5 py-1 rounded-lg uppercase tracking-wider transition-colors shadow-2xs whitespace-nowrap"
              >
                ค้นหา
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Status Quick Access Dropdown */}
          <div className="w-40 sm:w-44">
            <FilterDropdown
              label="สถานะงาน"
              options={statusOptions}
              value={filters.status}
              onChange={(val) => {
                onSetFilters({ ...filters, status: val });
                onSetPage(0);
              }}
              activeColorClass="bg-indigo-50 text-indigo-600 border-indigo-200"
              icon={<Filter className="w-3.5 h-3.5" />}
              placeholder="สถานะทั้งหมด"
            />
          </div>

          {/* Toggle Filters & Presets Button (h-10) */}
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className={`h-10 flex items-center justify-center gap-2 px-3.5 rounded-xl border text-xs font-bold transition-colors shrink-0 ${
              isExpanded
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                : 'bg-white text-slate-600 border-slate-200/90 hover:bg-slate-50 shadow-2xs'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">
              {isExpanded ? 'ซ่อนตัวกรอง' : 'ช่วงเวลา & Presets'}
            </span>
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Date & Preset Drawer */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] as const }}
            className="overflow-hidden bg-slate-50/70 border-t border-slate-200/70"
          >
            {/* Quick Presets Row */}
            <div className="px-4 sm:px-6 py-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-slate-200/50">
              <span className="text-[11px] font-bold text-slate-400 mr-1.5 shrink-0">
                ช่วงเวลาด่วน:
              </span>
              {presets.map((preset) => (
                <button
                  key={preset.label}
                  onClick={preset.onClick}
                  className="whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-semibold bg-white border border-slate-200/80 text-slate-600 hover:border-indigo-300 hover:text-indigo-600 transition-colors active:scale-95 flex items-center gap-1.5"
                >
                  <div className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Compact Date Range & Month Navigator Row */}
            <div className="px-4 sm:px-6 py-3 flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
              {/* Date Picker Row */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 bg-white px-3.5 py-2 rounded-xl border border-slate-200/80 shadow-2xs flex-1">
                <div className="flex items-center gap-1.5 shrink-0">
                  <Calendar className="w-4 h-4 text-indigo-500" />
                  <span className="text-xs font-bold text-slate-500 whitespace-nowrap">
                    ตั้งแต่วันที่
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-1">
                  <div className="flex-1 min-w-[115px]">
                    <CustomDatePicker
                      selected={filters.startDate}
                      onChange={handleStartDateChange}
                      placeholderText="เริ่มต้น"
                    />
                  </div>

                  <ArrowRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />

                  <div className="flex-1 min-w-[115px]">
                    <CustomDatePicker
                      selected={filters.endDate}
                      onChange={handleEndDateChange}
                      placeholderText="สิ้นสุด"
                    />
                  </div>
                </div>
              </div>

              {/* Month Navigator */}
              <div className="flex items-center justify-between sm:justify-start gap-3 bg-white px-3.5 py-2 rounded-xl border border-slate-200/80 shadow-2xs shrink-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-normal text-slate-400">เดือน:</span>
                  <span className="text-xs font-bold text-slate-700 tabular-nums">
                    {format(filters.startDate, 'MMMM yyyy', { locale: th })}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => onShiftMonth(-1)}
                    className="p-1.5 bg-slate-50 hover:bg-indigo-50 rounded-lg text-slate-500 hover:text-indigo-600 transition-colors border border-slate-200/60"
                    title="เดือนก่อนหน้า"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onShiftMonth(1)}
                    className="p-1.5 bg-slate-50 hover:bg-indigo-50 rounded-lg text-slate-500 hover:text-indigo-600 transition-colors border border-slate-200/60"
                    title="เดือนถัดไป"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default HistoryFilterBar;
