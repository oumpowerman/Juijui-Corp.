import React, { useMemo } from 'react';
import { TribunalReport, User } from '../../../types';
import { Inbox, ShieldAlert, Clock, ChevronRight, CheckSquare, Square } from 'lucide-react';

interface TribunalRequestsListProps {
    filteredReports: TribunalReport[];
    allUsers: User[];
    selectedIds: string[];
    selectedReport: TribunalReport | null;
    isLoading?: boolean;
    toggleSelect: (id: string, e: React.MouseEvent) => void;
    handleSelectAll: () => void;
    setSelectedReport: (report: TribunalReport) => void;
}

const TribunalRequestsList: React.FC<TribunalRequestsListProps> = ({
    filteredReports,
    allUsers,
    selectedIds,
    selectedReport,
    isLoading = false,
    toggleSelect,
    handleSelectAll,
    setSelectedReport
}) => {
    const pendingFiltered = useMemo(
        () => filteredReports.filter((r) => r.status === 'PENDING'),
        [filteredReports]
    );

    const allPendingSelected =
        pendingFiltered.length > 0 &&
        pendingFiltered.every((r) => selectedIds.includes(r.id));

    const getUserName = (uid: string) => {
        return allUsers.find((u) => u.id === uid)?.name || 'ผู้ใช้งานภายนอก';
    };

    const getUserPhoto = (uid: string) => {
        return allUsers.find((u) => u.id === uid)?.avatarUrl;
    };

    const getCategoryDetails = (catId: string) => {
        const list: Record<string, { label: string; color: string }> = {
            toilet: { label: '🚽 สุขา', color: 'bg-slate-100 text-slate-700 border-slate-200/70' },
            kitchen: { label: '🍽️ ของกิน/ครัว', color: 'bg-amber-50 text-amber-700 border-amber-200/70' },
            behavior: { label: '🗣️ พฤติกรรม', color: 'bg-orange-50 text-orange-700 border-orange-200/70' },
            property: { label: '🔨 ของพัง', color: 'bg-rose-50 text-rose-700 border-rose-200/70' },
            other: { label: '📝 อื่นๆ', color: 'bg-slate-100 text-slate-700 border-slate-200/70' }
        };
        return list[catId] || { label: `🏷️ ${catId}`, color: 'bg-indigo-50 text-indigo-700 border-indigo-200/70' };
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'PENDING':
                return {
                    label: 'รอตัดสิน',
                    classes: 'bg-amber-50 text-amber-700 border-amber-200'
                };
            case 'APPROVED':
                return {
                    label: 'อนุมัติฟ้อง',
                    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200'
                };
            case 'REJECTED':
                return {
                    label: 'ปัดตก',
                    classes: 'bg-rose-50 text-rose-700 border-rose-200'
                };
            default:
                return {
                    label: status,
                    classes: 'bg-slate-100 text-slate-700 border-slate-200'
                };
        }
    };

    return (
        <div className="lg:border-r border-slate-200/80 flex flex-col min-h-0 bg-white h-full">
            {/* Selector control header */}
            <div className="bg-slate-50/70 border-b border-slate-200/70 px-4 py-2.5 flex items-center justify-between text-xs shrink-0">
                <button
                    type="button"
                    onClick={handleSelectAll}
                    disabled={pendingFiltered.length === 0}
                    className="flex items-center gap-2 text-slate-600 hover:text-slate-900 focus:outline-none font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                >
                    {allPendingSelected ? (
                        <CheckSquare className="w-4 h-4 text-indigo-600 fill-indigo-50" />
                    ) : (
                        <Square className="w-4 h-4 text-slate-300" />
                    )}
                    {allPendingSelected ? 'ล้างที่เลือกไว้' : `เลือกคดีรอตัดสินทั้งหมด (${pendingFiltered.length})`}
                </button>
                <span className="text-slate-500 font-medium tabular-nums">
                    เลือกอยู่ {selectedIds.length} คดี
                </span>
            </div>

            {/* List Feed core body */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-2.5 pb-24 lg:pb-6">
                {isLoading && filteredReports.length === 0 ? (
                    <div className="p-10 text-center text-slate-400 text-xs">
                        กำลังโหลดบัญชีคดีศาล...
                    </div>
                ) : filteredReports.length === 0 ? (
                    <div className="p-10 text-center flex flex-col items-center justify-center">
                        <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center justify-center mb-3">
                            <Inbox className="w-6 h-6 text-slate-300" />
                        </div>
                        <h4 className="text-sm text-slate-700 font-bold">ไม่มีรายการคำร้องตามเงื่อนไขที่เลือก</h4>
                        <p className="text-xs text-slate-400 mt-1 max-w-xs leading-relaxed">
                            ลองเปลี่ยนตัวกรองด้านบน หรือรอรับคำร้องใหม่จากทีมงาน
                        </p>
                    </div>
                ) : (
                    filteredReports.map((report) => {
                        const isPending = report.status === 'PENDING';
                        const isSelectedBatch = selectedIds.includes(report.id);
                        const isInspected = selectedReport?.id === report.id;

                        const reporterName = report.is_anonymous ? 'สมาชิกไม่ประสงค์ออกนาม' : getUserName(report.reporter_id);
                        const reporterPhoto = report.is_anonymous ? null : getUserPhoto(report.reporter_id);
                        const targetName = report.target_id ? getUserName(report.target_id) : null;
                        const cat = getCategoryDetails(report.category);
                        const statusInfo = getStatusBadge(report.status);

                        return (
                            <div
                                key={report.id}
                                onClick={() => setSelectedReport(report)}
                                className={`group relative text-left rounded-2xl p-3.5 border transition-all cursor-pointer ${
                                    isInspected
                                        ? 'border-indigo-300 bg-indigo-50/50 ring-2 ring-indigo-500/10'
                                        : isSelectedBatch
                                            ? 'border-indigo-200 bg-indigo-50/20'
                                            : 'border-slate-200/80 bg-white hover:border-indigo-200 hover:bg-slate-50/50'
                                }`}
                            >
                                <div className="flex items-start gap-3">
                                    {/* Select checkbox (only PENDING cases can be batch-judged) */}
                                    {isPending ? (
                                        <button
                                            type="button"
                                            onClick={(e) => toggleSelect(report.id, e)}
                                            className="mt-0.5 shrink-0 text-slate-300 hover:text-indigo-600 focus:outline-none p-0.5"
                                            aria-label="เลือกคดีเพื่อตัดสินแบบกลุ่ม"
                                        >
                                            {isSelectedBatch ? (
                                                <CheckSquare className="w-4 h-4 text-indigo-600 fill-indigo-50" />
                                            ) : (
                                                <Square className="w-4 h-4 text-slate-300 group-hover:text-slate-400" />
                                            )}
                                        </button>
                                    ) : (
                                        <span
                                            className="mt-1.5 w-4 h-4 shrink-0 flex items-center justify-center"
                                            title="คดีนี้ตัดสินแล้ว"
                                        >
                                            <span className="w-1.5 h-1.5 rounded-full bg-slate-200" />
                                        </span>
                                    )}

                                    {/* Reporter avatar */}
                                    {reporterPhoto ? (
                                        <img
                                            src={reporterPhoto}
                                            alt={reporterName}
                                            className="w-9 h-9 rounded-full object-cover border border-slate-200/80 shrink-0"
                                            referrerPolicy="no-referrer"
                                        />
                                    ) : (
                                        <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 text-xs shrink-0 font-bold">
                                            {report.is_anonymous ? '🕵️' : reporterName.charAt(0)}
                                        </div>
                                    )}

                                    <div className="min-w-0 flex-1 text-left">
                                        <div className="flex items-center justify-between gap-2">
                                            <h4 className="text-xs text-slate-800 font-bold truncate">
                                                {reporterName}
                                            </h4>
                                            <span className={`text-[10px] px-2 py-0.5 rounded-md border shrink-0 font-semibold ${statusInfo.classes}`}>
                                                {statusInfo.label}
                                            </span>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[11px] text-slate-400 font-medium tabular-nums">
                                            <span className="inline-flex items-center gap-1">
                                                <Clock className="w-3 h-3 shrink-0" />
                                                {new Date(report.created_at).toLocaleDateString('th-TH', {
                                                    month: 'short',
                                                    day: 'numeric',
                                                    hour: '2-digit',
                                                    minute: '2-digit'
                                                })}
                                            </span>
                                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${cat.color}`}>
                                                {cat.label}
                                            </span>
                                        </div>

                                        {/* Target User */}
                                        {targetName && (
                                            <div className="mt-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 border border-rose-200/70 bg-rose-50/70 rounded-lg max-w-full">
                                                <ShieldAlert className="w-3 h-3 text-rose-500 shrink-0" />
                                                <span className="text-[11px] text-rose-800 font-medium truncate">
                                                    คดีฟ้อง: <strong className="font-bold">{targetName}</strong>
                                                </span>
                                            </div>
                                        )}

                                        {/* Description snippet */}
                                        <p className="text-[11px] text-slate-500 mt-1.5 line-clamp-2 italic">
                                            "{report.description}"
                                        </p>
                                    </div>

                                    <div className="self-center shrink-0 text-slate-300 group-hover:text-indigo-500 transition-colors">
                                        <ChevronRight className="w-4 h-4" />
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
};

export default TribunalRequestsList;

