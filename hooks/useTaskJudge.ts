import React from 'react';
import { User, AnnualHoliday } from '../types';

/**
 * Overdue task progressive penalties (`TASK_LATE`) have been migrated server-side
 * to multi-tenant, org-scoped Supabase `pg_cron` (`20261121000000_multitenant_task_late_penalty_pg_cron.sql`)
 * and Express Cron API (`POST /api/cron/run-task-late-judge`), with dynamic schedule
 * configuration in Master Data (`AUTO_JUDGE_CONFIG.task_late_check_time`).
 *
 * Moving this server-side guarantees 100% fairness across all group/team task
 * assignees regardless of individual login timing.
 * Kept as a clean no-op interface for backwards compatibility with `useAutoJudge`.
 */
export const useTaskJudge = (
    _currentUser: User | null,
    _isProcessingRef: React.MutableRefObject<Set<string>>,
    _processAction: any,
    _config: any,
    _gameLogs: any[],
    _isLoading: boolean
) => {
    const runTaskChecks = async (
        _today: Date,
        _todayStr: string,
        _holidays: AnnualHoliday[],
        _exceptions: any[],
        _userLeaves: any[]
    ) => {
        // Intentionally no-op: handled on schedule by org-scoped server pg_cron (`task_late_penalty_cron`).
    };

    return { runTaskChecks };
};
