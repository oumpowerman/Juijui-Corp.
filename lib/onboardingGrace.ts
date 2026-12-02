import { format, addDays, startOfDay, isBefore, isValid } from 'date-fns';
import { supabase } from './supabase';
import { AnnualHoliday, MasterOption, User } from '../types';
import { isWorkingDay } from '../utils/judgeUtils';

export const DEFAULT_ONBOARDING_GRACE_ENABLED = true;
export const DEFAULT_ONBOARDING_GRACE_DAYS = 2;
export const MIN_ONBOARDING_GRACE_DAYS = 1;
export const MAX_ONBOARDING_GRACE_DAYS = 14;

export const ONBOARDING_GRACE_EXEMPT_ACTIONS = new Set<string>([
    'ATTENDANCE_CHECK_IN',
    'ATTENDANCE_LATE',
    'ATTENDANCE_EARLY_LEAVE',
    'ATTENDANCE_UNAUTHORIZED_WFH',
    'ATTENDANCE_UNAUTHORIZED_ONSITE',
    'ATTENDANCE_FORGOT_CHECKOUT',
    'ATTENDANCE_ABSENT',
]);

export interface OnboardingGraceConfig {
    enabled: boolean;
    graceDays: number;
}

export interface OnboardingGraceStatus {
    enabled: boolean;
    isGracePeriod: boolean;
    graceDayNumber: number | null;
    totalGraceDays: number;
    remainingGraceDays: number;
    priorCheckInDays: number;
    elapsedWorkingDays: number;
}

export interface EvaluateOnboardingGraceParams {
    targetDate?: Date;
    startDate?: Date | string | null;
    createdAt?: Date | string | null;
    workDays?: number[] | null;
    priorAttendanceDates?: string[];
    approvedFullDayLeaveDates?: Set<string>;
    annualHolidays?: AnnualHoliday[];
    calendarExceptions?: Array<{ date: string; type: string }>;
    masterOptions?: Array<{ type?: string; key?: string; label?: string }>;
}

/**
 * Extract org-level Onboarding Grace Period settings from master_options (WORK_CONFIG).
 */
export function getOnboardingGraceConfig(
    masterOptions?: Array<{ type?: string; key?: string; label?: string }>
): OnboardingGraceConfig {
    const enabledOpt = masterOptions?.find(
        (o) => o.type === 'WORK_CONFIG' && o.key === 'ONBOARDING_GRACE_ENABLED'
    );
    const daysOpt = masterOptions?.find(
        (o) => o.type === 'WORK_CONFIG' && o.key === 'ONBOARDING_GRACE_DAYS'
    );

    const enabled = enabledOpt
        ? String(enabledOpt.label).trim().toLowerCase() !== 'false'
        : DEFAULT_ONBOARDING_GRACE_ENABLED;

    const parsedDays = daysOpt ? parseInt(String(daysOpt.label).trim(), 10) : DEFAULT_ONBOARDING_GRACE_DAYS;
    const graceDays = Number.isFinite(parsedDays)
        ? Math.min(MAX_ONBOARDING_GRACE_DAYS, Math.max(MIN_ONBOARDING_GRACE_DAYS, parsedDays))
        : DEFAULT_ONBOARDING_GRACE_DAYS;

    return { enabled, graceDays };
}

function toSafeDate(value?: Date | string | null): Date | null {
    if (!value) return null;
    const parsed = value instanceof Date ? value : new Date(value);
    return isValid(parsed) ? parsed : null;
}

/**
 * Pure evaluator for Hybrid Active Working Day & Check-in Grace Period.
 * Counts both:
 *   1. Distinct prior attendance check-in dates before targetDate (excluding ABSENT).
 *   2. Elapsed working days from effective start_date up to targetDate (excluding org holidays,
 *      personal off-days, and approved full-day leaves).
 */
export function evaluateOnboardingGraceStatus(
    params: EvaluateOnboardingGraceParams
): OnboardingGraceStatus {
    const { enabled, graceDays } = getOnboardingGraceConfig(params.masterOptions);

    if (!enabled || graceDays <= 0) {
        return {
            enabled: false,
            isGracePeriod: false,
            graceDayNumber: null,
            totalGraceDays: graceDays,
            remainingGraceDays: 0,
            priorCheckInDays: 0,
            elapsedWorkingDays: 0,
        };
    }

    const targetDate = startOfDay(params.targetDate || new Date());
    const targetDateStr = format(targetDate, 'yyyy-MM-dd');

    const effectiveStartRaw = toSafeDate(params.startDate) || toSafeDate(params.createdAt);
    if (!effectiveStartRaw) {
        return {
            enabled: true,
            isGracePeriod: false,
            graceDayNumber: null,
            totalGraceDays: graceDays,
            remainingGraceDays: 0,
            priorCheckInDays: 0,
            elapsedWorkingDays: 0,
        };
    }

    const effectiveStart = startOfDay(effectiveStartRaw);

    // Distinct prior check-in dates strictly before targetDateStr
    const uniquePriorDates = new Set<string>();
    (params.priorAttendanceDates || []).forEach((dateStr) => {
        if (dateStr && dateStr < targetDateStr) {
            uniquePriorDates.add(dateStr);
        }
    });
    const priorCheckInDays = uniquePriorDates.size;

    // If user already worked N or more prior days, grace period has ended
    if (priorCheckInDays >= graceDays) {
        return {
            enabled: true,
            isGracePeriod: false,
            graceDayNumber: null,
            totalGraceDays: graceDays,
            remainingGraceDays: 0,
            priorCheckInDays,
            elapsedWorkingDays: priorCheckInDays + 1,
        };
    }

    // Count working days from effectiveStart up to targetDate (inclusive)
    // Cap loop defensively at 90 calendar days so long-tenured employees exit fast
    let elapsedWorkingDays = 0;
    const holidays = params.annualHolidays || [];
    const exceptions = params.calendarExceptions || [];
    const leaveDates = params.approvedFullDayLeaveDates || new Set<string>();
    const pseudoUser = {
        startDate: effectiveStart,
        workDays: params.workDays && params.workDays.length > 0 ? params.workDays : [1, 2, 3, 4, 5],
    } as User;

    if (!isBefore(targetDate, effectiveStart)) {
        let cursor = effectiveStart;
        let safetyCounter = 0;
        while (!isBefore(targetDate, cursor) && safetyCounter < 90) {
            const cursorStr = format(cursor, 'yyyy-MM-dd');
            if (
                isWorkingDay(cursor, holidays, exceptions, pseudoUser) &&
                !leaveDates.has(cursorStr)
            ) {
                elapsedWorkingDays += 1;
                if (elapsedWorkingDays > graceDays) {
                    break;
                }
            }
            cursor = addDays(cursor, 1);
            safetyCounter += 1;
        }
        // If employee started more than 90 calendar days ago, definitely outside grace period
        if (safetyCounter >= 90 && elapsedWorkingDays <= graceDays) {
            elapsedWorkingDays = graceDays + 1;
        }
    }

    const isGracePeriod = priorCheckInDays < graceDays && elapsedWorkingDays <= graceDays;

    if (!isGracePeriod) {
        return {
            enabled: true,
            isGracePeriod: false,
            graceDayNumber: null,
            totalGraceDays: graceDays,
            remainingGraceDays: 0,
            priorCheckInDays,
            elapsedWorkingDays,
        };
    }

    const graceDayNumber = Math.min(
        graceDays,
        Math.max(1, priorCheckInDays + 1, elapsedWorkingDays)
    );
    const remainingGraceDays = Math.max(0, graceDays - graceDayNumber);

    return {
        enabled: true,
        isGracePeriod: true,
        graceDayNumber,
        totalGraceDays: graceDays,
        remainingGraceDays,
        priorCheckInDays,
        elapsedWorkingDays,
    };
}

/**
 * Async helper to fetch minimal org-scoped records and evaluate a user's
 * Onboarding Grace Period status for a target date (defaults to today).
 */
export async function fetchUserOnboardingGraceStatus(
    userId: string,
    targetDate: Date = new Date(),
    prefetched?: {
        masterOptions?: MasterOption[] | Array<{ type?: string; key?: string; label?: string }>;
        annualHolidays?: AnnualHoliday[];
        calendarExceptions?: Array<{ date: string; type: string }>;
        profile?: { startDate?: Date | string | null; createdAt?: Date | string | null; workDays?: number[] | null; currentOrgId?: string | null };
    }
): Promise<OnboardingGraceStatus> {
    const fallbackOff: OnboardingGraceStatus = {
        enabled: false,
        isGracePeriod: false,
        graceDayNumber: null,
        totalGraceDays: DEFAULT_ONBOARDING_GRACE_DAYS,
        remainingGraceDays: 0,
        priorCheckInDays: 0,
        elapsedWorkingDays: 0,
    };

    if (!userId) return fallbackOff;

    try {
        // 1. Load profile if not provided
        let startDate = prefetched?.profile?.startDate;
        let createdAt = prefetched?.profile?.createdAt;
        let workDays = prefetched?.profile?.workDays;
        let orgId = prefetched?.profile?.currentOrgId || null;

        if (!prefetched?.profile || (!startDate && !createdAt)) {
            const { data: prof } = await supabase
                .from('profiles')
                .select('start_date, created_at, work_days, current_org_id')
                .eq('id', userId)
                .maybeSingle();

            if (!prof) return fallbackOff;
            startDate = prof.start_date;
            createdAt = prof.created_at;
            workDays = prof.work_days;
            orgId = prof.current_org_id || orgId;
        }

        // 2. Load masterOptions (WORK_CONFIG) if not provided
        let masterOpts = prefetched?.masterOptions;
        if (!masterOpts || masterOpts.length === 0) {
            let optQuery = supabase
                .from('master_options')
                .select('type, key, label')
                .eq('type', 'WORK_CONFIG')
                .in('key', ['ONBOARDING_GRACE_ENABLED', 'ONBOARDING_GRACE_DAYS']);
            if (orgId) {
                optQuery = optQuery.eq('org_id', orgId);
            }
            const { data: opts } = await optQuery;
            masterOpts = opts || [];
        }

        const cfg = getOnboardingGraceConfig(masterOpts);
        if (!cfg.enabled || cfg.graceDays <= 0) {
            return {
                ...fallbackOff,
                totalGraceDays: cfg.graceDays,
            };
        }

        // Quick date-span pre-check: if effectiveStart is > 60 calendar days before targetDate, skip heavy DB reads
        const targetDay = startOfDay(targetDate);
        const effectiveStartDate = toSafeDate(startDate) || toSafeDate(createdAt);
        if (!effectiveStartDate) return fallbackOff;

        const diffMs = targetDay.getTime() - startOfDay(effectiveStartDate).getTime();
        const diffCalDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        if (diffCalDays > 60) {
            return {
                enabled: true,
                isGracePeriod: false,
                graceDayNumber: null,
                totalGraceDays: cfg.graceDays,
                remainingGraceDays: 0,
                priorCheckInDays: cfg.graceDays,
                elapsedWorkingDays: cfg.graceDays + 1,
            };
        }

        const targetDateStr = format(targetDay, 'yyyy-MM-dd');
        const startDateStr = format(startOfDay(effectiveStartDate), 'yyyy-MM-dd');

        // 3. Fetch prior attendance logs, approved full-day leaves, holidays & exceptions in parallel
        const [attRes, leavesRes, holidaysData, exceptionsData] = await Promise.all([
            supabase
                .from('attendance_logs')
                .select('date, status, check_in_time')
                .eq('user_id', userId)
                .lt('date', targetDateStr)
                .neq('status', 'ABSENT')
                .limit(cfg.graceDays + 5),
            supabase
                .from('leave_requests')
                .select('start_date, end_date, is_half_day')
                .eq('user_id', userId)
                .eq('status', 'APPROVED')
                .in('type', ['SICK', 'VACATION', 'PERSONAL', 'EMERGENCY', 'UNPAID'])
                .lte('start_date', targetDateStr)
                .gte('end_date', startDateStr),
            prefetched?.annualHolidays
                ? Promise.resolve(prefetched.annualHolidays)
                : (async () => {
                      let q = supabase
                          .from('annual_holidays')
                          .select('id, name, day, month, is_active')
                          .eq('is_active', true);
                      if (orgId) q = q.eq('org_id', orgId);
                      const { data } = await q;
                      return (data || []).map((h: any) => ({
                          id: h.id,
                          name: h.name,
                          day: h.day,
                          month: h.month,
                          isActive: h.is_active !== false,
                      })) as AnnualHoliday[];
                  })(),
            prefetched?.calendarExceptions
                ? Promise.resolve(prefetched.calendarExceptions)
                : (async () => {
                      let q = supabase
                          .from('calendar_exceptions')
                          .select('date, type')
                          .gte('date', startDateStr)
                          .lte('date', targetDateStr);
                      if (orgId) q = q.eq('org_id', orgId);
                      const { data } = await q;
                      return (data || []) as Array<{ date: string; type: string }>;
                  })(),
        ]);

        const priorAttendanceDates = (attRes.data || [])
            .filter((row: any) => row.status !== 'ABSENT' && (row.check_in_time || row.status !== 'LEAVE'))
            .map((row: any) => String(row.date));

        const approvedFullDayLeaveDates = new Set<string>();
        (leavesRes.data || []).forEach((lr: any) => {
            if (lr.is_half_day) return;
            const s = toSafeDate(lr.start_date);
            const e = toSafeDate(lr.end_date);
            if (!s || !e) return;
            let cursor = startOfDay(s);
            const endDay = startOfDay(e);
            let guard = 0;
            while (!isBefore(endDay, cursor) && guard < 60) {
                approvedFullDayLeaveDates.add(format(cursor, 'yyyy-MM-dd'));
                cursor = addDays(cursor, 1);
                guard += 1;
            }
        });

        return evaluateOnboardingGraceStatus({
            targetDate: targetDay,
            startDate,
            createdAt,
            workDays,
            priorAttendanceDates,
            approvedFullDayLeaveDates,
            annualHolidays: holidaysData,
            calendarExceptions: exceptionsData,
            masterOptions: masterOpts,
        });
    } catch (err) {
        console.warn('[OnboardingGrace] Failed to evaluate grace status:', err);
        return fallbackOff;
    }
}
