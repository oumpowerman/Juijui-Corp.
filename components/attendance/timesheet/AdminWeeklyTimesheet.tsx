import React, { useState, useEffect, useMemo } from 'react';
import { User } from '../../../types';
import { AttendanceLog } from '../../../types/attendance';
import { supabase } from '../../../lib/supabase';
import { 
    format, startOfWeek, endOfWeek, eachDayOfInterval, addWeeks, 
    isToday, startOfMonth, endOfMonth, addMonths, isWeekend
} from 'date-fns';
import th from 'date-fns/locale/th';
import { checkIsLate, hasPendingProvisionalTags } from '../../../lib/attendanceUtils';
import { useAnnualHolidays } from '../../../hooks/useAnnualHolidays';
import { useCalendarExceptions } from '../../../hooks/useCalendarExceptions';

// Import Separated Components
import TimesheetHeader from './TimesheetHeader';
import TimesheetTable from './TimesheetTable';
import TimesheetDetailModal from './TimesheetDetailModal';
import ExportSettingsModal from './ExportSettingsModal';
import { useMasterDataContext } from '../../../context/MasterDataContext';
import { useCompanies } from '../../../hooks/useCompanies';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { BRAND_CONFIG } from '../../../config/brand';
import { getActiveOrgIdSync, getOrgChannelName } from '../../../lib/tenantStorage';

// --- Main Dashboard ---
const AdminWeeklyTimesheet: React.FC<{ 
    users: User[];
    onApproveMember?: (id: string) => void;
    onRemoveMember?: (id: string) => void;
}> = ({ users, onApproveMember, onRemoveMember }) => {
    const { masterOptions } = useMasterDataContext();
    const { activeCompanies } = useCompanies();
    const shouldHideAdmins = BRAND_CONFIG.hideAdminFromAttendanceDashboardMode === 2;
    const showPendingInTimesheet = BRAND_CONFIG.showPendingMembersInTimesheetMode === 2;
    const pendingMembers = useMemo(() => users.filter(u => !u.isApproved && u.isActive), [users]);
    
    // Toast state
    const [exportToast, setExportToast] = useState<{ filename: string; id: string } | null>(null);

    // Auto-dismiss Toast
    useEffect(() => {
        if (exportToast) {
            const timer = setTimeout(() => {
                setExportToast(null);
            }, 5000);
            return () => clearTimeout(timer);
        }
    }, [exportToast]);

    // View States
    const [viewMode, setViewMode] = useState<'WEEK' | 'MONTH'>('WEEK');
    const [showExportSettings, setShowExportSettings] = useState(false);
    const [isToolsExpanded, setIsToolsExpanded] = useState(false);

    const workConfig = useMemo(() => {
        const startTime = masterOptions.find(o => o.type === 'WORK_CONFIG' && o.key === 'START_TIME')?.label || '10:00';
        const buffer = parseInt(masterOptions.find(o => o.type === 'WORK_CONFIG' && o.key === 'LATE_BUFFER')?.label || '15');
        const shiftsEnabled = masterOptions.find(o => o.type === 'WORK_CONFIG' && o.key === 'MULTIPLE_SHIFTS_ENABLED')?.label === 'true';
        const shiftsList = masterOptions.find(o => o.type === 'WORK_CONFIG' && o.key === 'MULTIPLE_SHIFTS_LIST')?.label || '';
        return {
            startTime,
            buffer,
            multipleShifts: {
                enabled: shiftsEnabled,
                shiftsList
            }
        };
    }, [masterOptions]);
    const [currentDate, setCurrentDate] = useState(new Date());
    const [searchTerm, setSearchTerm] = useState('');
    const [filterDepartment, setFilterDepartment] = useState('ALL');
    const [filterCompany, setFilterCompany] = useState('ALL');
    const [filterStatus, setFilterStatus] = useState<'ALL' | 'LATE' | 'ABSENT'>('ALL');
    const [showInactive, setShowInactive] = useState(false);
    const [filterProvisionalOnly, setFilterProvisionalOnly] = useState(false);
    
    // Data States
    const [logs, setLogs] = useState<AttendanceLog[]>([]);

    // Compute Provisional Count
    const provisionalCount = useMemo(() => {
        return logs.filter(l => hasPendingProvisionalTags(l.note)).length;
    }, [logs]);
    const [leaveRequests, setLeaveRequests] = useState<any[]>([]);
    const [otRequests, setOtRequests] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedLog, setSelectedLog] = useState<AttendanceLog | null>(null);
    const [selectedLeaveRequest, setSelectedLeaveRequest] = useState<any | null>(null);
    const [selectedLeaveRequests, setSelectedLeaveRequests] = useState<any[]>([]);
    const [selectedOtRequest, setSelectedOtRequest] = useState<any | null>(null);
    const [selectedUser, setSelectedUser] = useState<any | null>(null);

    // Smart Calendar Data
    const { annualHolidays } = useAnnualHolidays();
    const { exceptions } = useCalendarExceptions();

    // Helper: Get Effective Status for a Day
    const getEffectiveDayStatus = (date: Date) => {
        const dateStr = format(date, 'yyyy-MM-dd');
        
        // 1. Exception (Highest Priority)
        const exception = exceptions.find(e => e.date === dateStr);
        if (exception) return { status: exception.type, source: 'EXCEPTION', desc: exception.description || (exception.type === 'WORK_DAY' ? 'วันทำงานพิเศษ' : 'วันหยุดพิเศษ') };

        // 2. Annual Holiday
        const holiday = annualHolidays.find(h => h.day === date.getDate() && h.month === date.getMonth() + 1 && h.isActive);
        if (holiday) return { status: 'HOLIDAY' as const, source: 'ANNUAL', desc: holiday.name };

        // 3. Weekend
        if (isWeekend(date)) return { status: 'HOLIDAY' as const, source: 'WEEKEND', desc: 'วันหยุดสุดสัปดาห์' };

        // 4. Default
        return { status: 'WORK_DAY' as const, source: 'DEFAULT', desc: 'วันทำงานปกติ' };
    };

    // Calculate Range
    const dateRange = useMemo(() => {
        const start = viewMode === 'WEEK' 
            ? startOfWeek(currentDate, { weekStartsOn: 1 }) 
            : startOfMonth(currentDate);
        const end = viewMode === 'WEEK' 
            ? endOfWeek(currentDate, { weekStartsOn: 1 }) 
            : endOfMonth(currentDate);
        return eachDayOfInterval({ start, end });
    }, [currentDate, viewMode]);

    const [activeOrgId, setActiveOrgId] = useState<string>(() => getActiveOrgIdSync());

    useEffect(() => {
        const handleWorkspaceSwitch = (e: Event) => {
            const customEvent = e as CustomEvent<{ orgId?: string }>;
            const nextOrgId = customEvent.detail?.orgId || getActiveOrgIdSync();
            setActiveOrgId(nextOrgId);
            setLogs([]);
            setLeaveRequests([]);
            setOtRequests([]);
        };
        window.addEventListener('org-workspace-switched', handleWorkspaceSwitch);
        return () => window.removeEventListener('org-workspace-switched', handleWorkspaceSwitch);
    }, []);

    // Fetch Data (Org-Scoped) & Single Consolidated Realtime Channel
    useEffect(() => {
        const currentOrgId = activeOrgId || getActiveOrgIdSync();
        const startStr = format(dateRange[0], 'yyyy-MM-dd');
        const endStr = format(dateRange[dateRange.length - 1], 'yyyy-MM-dd');

        const fetchData = async () => {
            setIsLoading(true);
            try {
                // 1. Fetch Logs (Org-Scoped)
                const { data: logData, error: logError } = await supabase
                    .from('attendance_logs')
                    .select('*')
                    .eq('org_id', currentOrgId)
                    .gte('date', startStr)
                    .lte('date', endStr);

                if (logError) throw logError;
                setLogs((logData || []).map((l: any) => ({
                    id: l.id, userId: l.user_id, date: l.date,
                    checkInTime: l.check_in_time ? new Date(l.check_in_time) : null,
                    checkOutTime: l.check_out_time ? new Date(l.check_out_time) : null,
                    workType: l.work_type, status: l.status, note: l.note,
                    locationName: l.location_name, checkOutLocationName: l.check_out_location_name
                })));

                // 2. Fetch Leave Requests (Org-Scoped)
                const { data: leaveData, error: leaveError } = await supabase
                    .from('leave_requests')
                    .select('*')
                    .eq('org_id', currentOrgId)
                    .or(`and(start_date.lte.${endStr},end_date.gte.${startStr})`);
                
                if (leaveError) throw leaveError;
                setLeaveRequests(leaveData || []);

                // 3. Fetch OT Requests (Org-Scoped)
                const { data: otData, error: otError } = await supabase
                    .from('ot_requests')
                    .select('*')
                    .eq('org_id', currentOrgId)
                    .gte('date', startStr)
                    .lte('date', endStr);
                
                if (otError) throw otError;
                setOtRequests(otData || []);

            } catch (err) {
                console.error("Fetch data failed", err);
            } finally {
                setIsLoading(false);
            }
        };

        fetchData();

        // Single Consolidated Org-Scoped Realtime Channel
        const timesheetChannel = supabase.channel(getOrgChannelName('admin-timesheet-consolidated', activeOrgId))
            .on('postgres_changes', { 
                event: '*', 
                schema: 'public', 
                table: 'attendance_logs',
                filter: `date=gte.${startStr}&date=lte.${endStr}`
            }, () => fetchData())
            .on('postgres_changes', { 
                event: '*', 
                schema: 'public', 
                table: 'leave_requests'
            }, () => fetchData())
            .on('postgres_changes', { 
                event: '*', 
                schema: 'public', 
                table: 'ot_requests',
                filter: `date=gte.${startStr}&date=lte.${endStr}`
            }, () => fetchData())
            .subscribe();

        return () => {
            supabase.removeChannel(timesheetChannel);
        };
    }, [dateRange, activeOrgId]);

    // Department Grouping Logic
    const departments = useMemo(() => {
        const set = new Set(
            users
                .filter(u => !(shouldHideAdmins && u.role === 'ADMIN'))
                .map(u => u.position || 'General')
        );
        return Array.from(set).sort();
    }, [users, shouldHideAdmins]);

    const filteredAndGroupedUsers = useMemo(() => {
        const filtered = users.filter(u => {
            if (shouldHideAdmins && u.role === 'ADMIN') return false;

            const matchesSearch = u.name.toLowerCase().includes(searchTerm.toLowerCase());
            const matchesDept = filterDepartment === 'ALL' || u.position === filterDepartment;
            const matchesCompany = filterCompany === 'ALL' || 
                u.companyId === filterCompany || 
                u.company?.id === filterCompany || 
                u.company?.shortName === filterCompany ||
                (filterCompany === 'JJ' && (!u.companyId || u.company?.shortName === 'JJ'));
            const matchesActive = showInactive || u.isActive;
            
            if (!matchesActive || !matchesCompany) return false;

            if (filterProvisionalOnly) {
                const userLogs = logs.filter(l => l.userId === u.id);
                const hasProv = userLogs.some(l => hasPendingProvisionalTags(l.note));
                if (!hasProv) return false;
            }
            
            if (filterStatus === 'ALL') return matchesSearch && matchesDept;
            
            const userLogs = logs.filter(l => l.userId === u.id);
            if (filterStatus === 'LATE') {
                // Logic for late can be added here if needed
                return matchesSearch && matchesDept;
            }
            return matchesSearch && matchesDept;
        });

        // Grouping
        const groups: Record<string, User[]> = {};
        filtered.forEach(u => {
            const dept = u.position || 'General';
            if (!groups[dept]) groups[dept] = [];
            groups[dept].push(u);
        });
        return groups;
    }, [users, searchTerm, filterDepartment, filterCompany, filterStatus, showInactive, logs, filterProvisionalOnly]);

    const nav = (offset: number) => {
        setCurrentDate(prev => viewMode === 'WEEK' ? addWeeks(prev, offset) : addMonths(prev, offset));
    };

    const handleExportCSV = () => {
        setShowExportSettings(true);
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-700">
            {showPendingInTimesheet && pendingMembers.length > 0 && (
                <div className="bg-orange-50 border border-orange-100 rounded-2xl p-4 animate-in slide-in-from-top-2">
                    <h3 className="font-bold text-orange-800 mb-3 flex items-center text-sm">
                        <span className="bg-orange-200 text-orange-800 px-2 py-0.5 rounded-lg mr-2 text-xs">Waiting</span>
                        รออนุมัติเข้าทีม ({pendingMembers.length})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {pendingMembers.map(member => (
                            <div key={member.id} className="bg-white p-3 rounded-xl shadow-sm border border-orange-100 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    {member.avatarUrl ? (
                                        <img src={member.avatarUrl} className="w-10 h-10 rounded-full object-cover bg-gray-200" referrerPolicy="no-referrer" />
                                    ) : (
                                        <div className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center text-gray-500 font-bold">{member.name.charAt(0)}</div>
                                    )}
                                    <div>
                                        <p className="font-bold text-sm text-gray-800">{member.name}</p>
                                        <p className="text-xs text-gray-500">{member.position || 'No Position'}</p>
                                    </div>
                                </div>
                                <div className="flex gap-1">
                                    <button onClick={() => onApproveMember?.(member.id)} className="p-2 bg-green-100 text-green-600 rounded-lg hover:bg-green-200 transition-colors cursor-pointer"><Check className="w-4 h-4" /></button>
                                    <button onClick={() => onRemoveMember?.(member.id)} className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors cursor-pointer"><X className="w-4 h-4" /></button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
            
            <TimesheetHeader 
                viewMode={viewMode}
                setViewMode={setViewMode}
                dateRange={dateRange}
                onNav={nav}
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                filterDepartment={filterDepartment}
                setFilterDepartment={setFilterDepartment}
                departments={departments}
                filterCompany={filterCompany}
                setFilterCompany={setFilterCompany}
                companies={activeCompanies}
                showInactive={showInactive}
                setShowInactive={setShowInactive}
                onExportCSV={handleExportCSV}
                isToolsExpanded={isToolsExpanded}
                setIsToolsExpanded={setIsToolsExpanded}
                provisionalCount={provisionalCount}
                filterProvisionalOnly={filterProvisionalOnly}
                setFilterProvisionalOnly={setFilterProvisionalOnly}
            />

            <TimesheetTable 
                isLoading={isLoading}
                dateRange={dateRange}
                filteredAndGroupedUsers={filteredAndGroupedUsers}
                logs={logs}
                leaveRequests={leaveRequests}
                otRequests={otRequests}
                getEffectiveDayStatus={getEffectiveDayStatus}
                workConfig={workConfig}
                onCellClick={(log, leaveReq, otReq, user, allReqs) => {
                    setSelectedLog(log);
                    setSelectedLeaveRequest(leaveReq);
                    setSelectedLeaveRequests(allReqs || (leaveReq ? [leaveReq] : []));
                    setSelectedOtRequest(otReq);
                    setSelectedUser(user);
                }}
            />

            <AnimatePresence>
                {(selectedLog || selectedLeaveRequest || selectedOtRequest) && (
                    <TimesheetDetailModal 
                        key="timesheet-detail-modal"
                        log={selectedLog}
                        leaveRequest={selectedLeaveRequest}
                        leaveRequests={selectedLeaveRequests}
                        otRequest={selectedOtRequest}
                        user={selectedUser}
                        onClose={() => {
                            setSelectedLog(null);
                            setSelectedLeaveRequest(null);
                            setSelectedLeaveRequests([]);
                            setSelectedOtRequest(null);
                            setSelectedUser(null);
                        }}
                    />
                )}
                {exportToast && (
                    <motion.div
                        key={exportToast.id}
                        initial={{ opacity: 0, y: -20, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -20, scale: 0.95 }}
                        transition={{ type: "spring", stiffness: 350, damping: 25 }}
                        className="fixed top-6 right-6 z-[250] bg-white/95 backdrop-blur-md border border-emerald-100 shadow-2xl rounded-2xl p-4 pr-12 max-w-sm w-full flex items-center gap-3.5"
                    >
                        <div className="w-10 h-10 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center border border-emerald-100 shrink-0">
                            <Check className="w-5 h-5 stroke-[2.5]" />
                        </div>
                        <div className="min-w-0 flex-1 text-left">
                            <p className="text-xs font-bold text-slate-800">ดาวน์โหลดสำเร็จแล้ว! 📥</p>
                            <p className="text-[10px] font-semibold text-slate-400 truncate mt-0.5" title={exportToast.filename}>
                                {exportToast.filename}
                            </p>
                        </div>
                        <button
                            onClick={() => setExportToast(null)}
                            className="absolute top-4 right-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </motion.div>
                )}
            </AnimatePresence>

            <ExportSettingsModal 
                isOpen={showExportSettings}
                onClose={() => setShowExportSettings(false)}
                dateRange={dateRange}
                filteredAndGroupedUsers={filteredAndGroupedUsers}
                logs={logs}
                leaveRequests={leaveRequests}
                getEffectiveDayStatus={getEffectiveDayStatus}
                workConfig={workConfig}
                viewMode={viewMode}
                onExportSuccess={(filename) => setExportToast({ filename, id: Date.now().toString() })}
            />
        </div>
    );
};

export default AdminWeeklyTimesheet;
