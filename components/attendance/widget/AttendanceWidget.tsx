
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMasterData } from '../../../hooks/useMasterData';
import { useLeaveRequests } from '../../../hooks/useLeaveRequests';
import { User } from '../../../types';
import { LeaveType } from '../../../types/attendance';
import { getTypesByCategory } from '../../../constants/attendanceRegistry';
import { isWithinInterval, startOfDay, endOfDay, isFuture, isSameDay, isValid } from 'date-fns';

import AttendanceControl from '../containers/AttendanceControl';
import AttendanceStats from '../containers/AttendanceStats';
import AttendanceAlerts from '../containers/AttendanceAlerts';
import UpcomingLeaveList from './UpcomingLeaveList';
import LeaveRequestModal from '../leave-request/LeaveRequestModal';
import OnboardingGraceBanner from './OnboardingGraceBanner';
import { fetchUserOnboardingGraceStatus, OnboardingGraceStatus } from '../../../lib/onboardingGrace';

interface AttendanceWidgetProps {
    user: User;
    onNavigateToHistory?: (date?: string, requestType?: LeaveType) => void;
}

const AttendanceWidget: React.FC<AttendanceWidgetProps> = ({ user, onNavigateToHistory }) => {
    const [searchParams, setSearchParams] = useSearchParams();

    // Hooks
    const { masterOptions, annualHolidays, calendarExceptions } = useMasterData(); 
    const { submitRequest, leaveUsage, pendingUsage, requests } = useLeaveRequests(user);

    // UI State
    const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
    const [leaveModalType, setLeaveModalType] = useState<LeaveType | undefined>(undefined);
    const [linkedRemoteType, setLinkedRemoteType] = useState<'WFH' | 'ONSITE' | undefined>(undefined);
    const [isCheckInModalOpen, setIsCheckInModalOpen] = useState(false);
    const [isInstantCheckIn, setIsInstantCheckIn] = useState<boolean>(false);
    const [graceStatus, setGraceStatus] = useState<OnboardingGraceStatus | null>(null);

    // Evaluate Onboarding Grace Period status (based on Master Data WORK_CONFIG)
    useEffect(() => {
        let isMounted = true;
        fetchUserOnboardingGraceStatus(user.id, new Date(), {
            masterOptions,
            annualHolidays,
            calendarExceptions,
            profile: {
                startDate: user.startDate,
                createdAt: user.createdAt,
                workDays: user.workDays,
                currentOrgId: user.currentOrgId,
            },
        }).then((status) => {
            if (isMounted) setGraceStatus(status);
        });
        return () => {
            isMounted = false;
        };
    }, [user.id, user.startDate, user.createdAt, user.workDays, user.currentOrgId, masterOptions, annualHolidays, calendarExceptions]);

    // Auto-trigger Check-in Modal if action=checkin or triggerCheckIn=true query param exists
    useEffect(() => {
        const action = searchParams.get('action');
        const trigger = searchParams.get('triggerCheckIn');
        if (action === 'checkin' || trigger === 'true') {
            setIsCheckInModalOpen(true);
            // Clean up the URL parameters so it doesn't trigger again on manual page refresh
            setSearchParams(prev => {
                const next = new URLSearchParams(prev);
                next.delete('action');
                next.delete('triggerCheckIn');
                return next;
            }, { replace: true });
        }
    }, [searchParams, setSearchParams]);

    // --- TIME-SCOPED LOGIC V12 (The Fix) ---
    const today = new Date();

    // 1. "Today's Active Leave" (Affects Current Status)
    const todayActiveLeave = useMemo(() => {
        const CORRECTION_TYPES = getTypesByCategory('CORRECTION');

        const activeRequests = requests.filter(req => {
            if (req.status === 'REJECTED') return false;
            
            const startDate = new Date(req.startDate);
            const endDate = new Date(req.endDate);
            
            // Safety check: ensure dates are valid
            if (!isValid(startDate) || !isValid(endDate)) return false;
            
            const start = startOfDay(startDate);
            const end = endOfDay(endDate);
            
            // Safety check: only call isWithinInterval if start <= end
            if (start > end) return false;
            
            return isWithinInterval(today, { start, end });
        });

        if (activeRequests.length === 0) return null;

        activeRequests.sort((a, b) => {
            const isCorrA = CORRECTION_TYPES.includes(a.type);
            const isCorrB = CORRECTION_TYPES.includes(b.type);

            const getScore = (req: typeof a, isCorr: boolean) => {
                if (!isCorr && req.status === 'APPROVED') return 1;
                if (!isCorr && req.status === 'PENDING') return 2;
                if (isCorr) return 3;
                return 4;
            };

            return getScore(a, isCorrA) - getScore(b, isCorrB);
        });

        return activeRequests[0];
    }, [requests, today]);

    // 2. "Future Requests" (For Upcoming UI - Non-blocking)
    const upcomingRequests = useMemo(() => {
        return requests
            .filter(req => {
                const startDate = new Date(req.startDate);
                if (!isValid(startDate)) return false;
                
                const start = startOfDay(startDate);
                return isFuture(start) && !isSameDay(start, today) && req.status !== 'REJECTED';
            })
            .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())
            .slice(0, 3);
    }, [requests, today]);

    // 3. Approved WFH Check
    const todayApprovedWFH = useMemo(() => {
        return todayActiveLeave?.type === 'WFH' && todayActiveLeave.status === 'APPROVED';
    }, [todayActiveLeave]);

    // --- Handlers ---
    const handleLeaveSubmit = useCallback(async (
        type: LeaveType, 
        start: Date, 
        end: Date, 
        reason: string, 
        files?: File[], 
        linkedRemoteType?: 'WFH' | 'ONSITE',
        isHalfDay?: boolean,
        halfDaySession?: string,
        isInstant?: boolean,
        coords?: { lat?: number | null; lng?: number | null; locationName?: string | null }
    ): Promise<boolean> => {
        const result = await submitRequest(
            type, 
            start, 
            end, 
            reason, 
            files, 
            linkedRemoteType, 
            isHalfDay, 
            halfDaySession, 
            isInstant !== undefined ? isInstant : isInstantCheckIn,
            coords
        );
        if (result) {
            setIsCheckInModalOpen(false);
        }
        return !!result;
    }, [submitRequest, isInstantCheckIn]);

    const handleCloseLeaveModal = useCallback(() => {
        setIsLeaveModalOpen(false);
        setLeaveModalType(undefined);
        setLinkedRemoteType(undefined);
        setIsInstantCheckIn(false);
    }, []);

    const handleOpenLeaveModal = useCallback((type?: LeaveType, workType?: 'WFH' | 'ONSITE', isInstant: boolean = false) => {
        setLeaveModalType(type);
        setLinkedRemoteType(workType);
        setIsInstantCheckIn(isInstant);
        setIsLeaveModalOpen(true);
    }, []);

    return (
        <div className="space-y-6">
            {/* 1. Alerts Section */}
            <AttendanceAlerts 
                userId={user.id} 
                onAction={onNavigateToHistory}
            />

            {/* 1.5 Onboarding Grace Period Banner (New Employee 1-N Working Days) */}
            {graceStatus?.isGracePeriod && (
                <OnboardingGraceBanner status={graceStatus} />
            )}

            {/* 2. Control Center */}
            <AttendanceControl 
                user={user}
                todayActiveLeave={todayActiveLeave}
                requests={requests}
                onLeaveSubmit={handleLeaveSubmit}
                onOpenLeave={handleOpenLeaveModal}
                isCheckInModalOpen={isCheckInModalOpen}
                setIsCheckInModalOpen={setIsCheckInModalOpen}
            />

            {/* 3. Stats Board */}
            <AttendanceStats userId={user.id} />

            {/* 4. Future Requests */}
            <UpcomingLeaveList requests={upcomingRequests} />

            {/* Modals */}
            <LeaveRequestModal 
                isOpen={isLeaveModalOpen}
                onClose={handleCloseLeaveModal}
                onSubmit={handleLeaveSubmit}
                masterOptions={masterOptions}
                leaveUsage={leaveUsage}
                pendingUsage={pendingUsage}
                requests={requests} 
                fixedType={leaveModalType}
                linkedRemoteType={linkedRemoteType}
                isInstantCheckIn={isInstantCheckIn}
            />
        </div>
    );
};

export default AttendanceWidget;
