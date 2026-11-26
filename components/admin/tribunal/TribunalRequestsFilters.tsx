import React from 'react';
import { Search } from 'lucide-react';

export type TribunalCategoryFilter =
    | 'ALL'
    | 'TOILET'
    | 'KITCHEN'
    | 'BEHAVIOR'
    | 'PROPERTY'
    | 'OTHER'
    | 'CRITICAL_SEVERITY';

export type TribunalStatusFilter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';
export type TribunalSortBy = 'NEWEST' | 'OLDEST' | 'REPORTER' | 'TARGET';

interface TribunalRequestsFiltersProps {
    searchQuery: string;
    setSearchQuery: (val: string) => void;
    filterCategory: TribunalCategoryFilter;
    setFilterCategory: (val: TribunalCategoryFilter) => void;
    filterStatus: TribunalStatusFilter;
    setFilterStatus: (val: TribunalStatusFilter) => void;
    sortBy: TribunalSortBy;
    setSortBy: (val: TribunalSortBy) => void;
    reportsLength: number;
    filteredCount: number;
}

const TribunalRequestsFilters: React.FC<TribunalRequestsFiltersProps> = ({
    searchQuery,
    setSearchQuery,
    filterCategory,
    setFilterCategory,
    filterStatus,
    setFilterStatus,
    sortBy,
    setSortBy,
    reportsLength,
    filteredCount,
}) => {
    return (
        <div className="bg-slate-100/70 border-b border-slate-200 px-4 sm:px-5 md:px-8 py-3 flex flex-wrap gap-2 md:items-center justify-between shrink-0">
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                <div className="relative w-full sm:w-56 md:w-64">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                        type="text"
                        placeholder="ค้นหาชื่อผู้ฟ้อง ผู้ถูกร้อง หรือรายละเอียด..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9 pr-3 py-1.5 border border-slate-200 rounded-xl text-[11px] bg-white text-slate-800 placeholder-slate-400 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 w-full"
                    />
                </div>

                <select
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value as TribunalCategoryFilter)}
                    className="bg-white border border-slate-200 text-[11px] rounded-xl px-2.5 py-1.5 text-slate-600 font-medium focus:outline-none"
                >
                    <option value="ALL">📂 หมวดหมู่ทั้งหมด ({reportsLength})</option>
                    <option value="TOILET">🚽 หมวดหมู่สุขา</option>
                    <option value="KITCHEN">🍽️ หมวดหมู่ของกิน/ครัว</option>
                    <option value="BEHAVIOR">🗣️ หมวดหมู่พฤติกรรม</option>
                    <option value="PROPERTY">🔨 ของในออฟฟิศพัง</option>
                    <option value="OTHER">📝 อื่นๆ/ทั่วไป</option>
                    <option value="CRITICAL_SEVERITY">⚠️ ความร้ายแรงขั้นวิกฤต</option>
                </select>

                <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value as TribunalStatusFilter)}
                    className="bg-white border border-slate-200 text-[11px] rounded-xl px-2.5 py-1.5 text-slate-600 font-medium focus:outline-none"
                >
                    <option value="ALL">🔵 ทุกสถานะคดีความ</option>
                    <option value="PENDING">🟡 รอดำเนินการตัดสิน</option>
                    <option value="APPROVED">🟢 อนุมัติฟ้องและรับโทษ</option>
                    <option value="REJECTED">🔴 ปัดตกคำร้อง/ตีกลับ</option>
                </select>

                <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as TribunalSortBy)}
                    className="bg-white border border-slate-200 text-[11px] rounded-xl px-2.5 py-1.5 text-slate-600 font-medium focus:outline-none"
                >
                    <option value="NEWEST">⏳ ล่าสุดก่อน</option>
                    <option value="OLDEST">⏳ เก่าสุดก่อน</option>
                    <option value="REPORTER">👤 เรียงตามผู้ยื่นร้อง</option>
                    <option value="TARGET">👤 เรียงตามผู้ถูกฟ้อง</option>
                </select>
            </div>

            <div className="text-[11px] text-slate-500 font-medium tabular-nums">
                แสดง <strong className="text-slate-800 font-bold">{filteredCount}</strong> รายการ
            </div>
        </div>
    );
};

export default TribunalRequestsFilters;

