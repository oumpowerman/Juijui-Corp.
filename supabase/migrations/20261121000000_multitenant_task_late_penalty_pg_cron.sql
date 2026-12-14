-- ============================================================================
-- ENTERPRISE MULTI-TENANT TASK LATE PENALTY PG_CRON MIGRATION
-- ============================================================================
-- Scope:
--   1. Multi-tenant `task_late_penalty_cron(target_org_id UUID DEFAULT NULL)`
--      iterating only eligible organizations (`is_org_cron_eligible`) and
--      active, approved, non-DEATH members across all assignees in `assignee_ids`.
--   2. Ensures 100% fairness for group/team tasks: all assignees of an overdue
--      task are evaluated simultaneously in a single server-side pass rather
--      than depending on client login timing.
--   3. Respects `AUTO_JUDGE_CONFIG` (`allow_holiday_penalty`, `task_late_check_time`)
--      and `PENALTY_RATES` (`HP_PENALTY_LATE`, `HP_PENALTY_LATE_MULTIPLIER`,
--      `COIN_PENALTY_LATE_PER_DAY`).
--   4. Skips completed/cancelled/unscheduled/waiting/review statuses, org holidays
--      (unless `allow_holiday_penalty` is true), and individual approved/pending leave.
--   5. Dynamic `sync_task_late_penalty_cron_job()` triggered by `game_configs`
--      updates to `AUTO_JUDGE_CONFIG` (default 09:00 Asia/Bangkok).
-- ============================================================================

-- Performance index for org-scoped overdue task scans
CREATE INDEX IF NOT EXISTS idx_tasks_org_end_date_status
    ON public.tasks(org_id, end_date, status);

-- ============================================================================
-- 1. Multi-Tenant Task Late Penalty Cron Function
-- ============================================================================
CREATE OR REPLACE FUNCTION public.task_late_penalty_cron(
    target_org_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    org_rec RECORD;
    sub_result JSONB;
    total_orgs INT := 0;
    total_tasks INT := 0;
    total_penalties INT := 0;
    skipped_holiday_orgs INT := 0;

    bkk_now TIMESTAMP;
    today_date DATE;

    auto_judge_cfg JSONB;
    penalty_rates_cfg JSONB;
    allow_holiday_penalty BOOLEAN := FALSE;
    base_penalty INT := 5;
    late_multiplier INT := 2;
    coin_penalty_per_day INT := 5;

    exception_type TEXT;
    is_holiday_day BOOLEAN := FALSE;

    task_rec RECORD;
    member_id UUID;
    norm_status TEXT;
    deadline_date DATE;
    days_late INT;
    progressive_hp_damage INT;

    is_member_eligible BOOLEAN;
    on_leave BOOLEAN;
    already_penalized BOOLEAN;
    penalty_tag TEXT;

    profile_rec RECORD;
    new_hp INT;
    new_points INT;
    is_death BOOLEAN;
    death_cnt INT;
    task_label TEXT;
    task_had_penalty BOOLEAN;
BEGIN
    -- If called without target_org_id, iterate safely over all eligible active organizations
    IF target_org_id IS NULL THEN
        FOR org_rec IN
            SELECT id FROM public.organizations
            WHERE is_active = TRUE
              AND COALESCE(subscription_status, 'ACTIVE') IN ('TRIAL', 'ACTIVE', 'GRACE_PERIOD')
              AND (expires_at IS NULL OR expires_at > now())
        LOOP
            sub_result := public.task_late_penalty_cron(org_rec.id);
            total_orgs := total_orgs + COALESCE((sub_result->>'organizations_processed')::INT, 0);
            total_tasks := total_tasks + COALESCE((sub_result->>'tasks_evaluated')::INT, 0);
            total_penalties := total_penalties + COALESCE((sub_result->>'penalties_applied')::INT, 0);
            skipped_holiday_orgs := skipped_holiday_orgs + COALESCE((sub_result->>'skipped_holiday_orgs')::INT, 0);
        END LOOP;

        RETURN jsonb_build_object(
            'organizations_processed', total_orgs,
            'tasks_evaluated', total_tasks,
            'penalties_applied', total_penalties,
            'skipped_holiday_orgs', skipped_holiday_orgs,
            'executed_at', now()
        );
    END IF;

    IF NOT public.is_org_cron_eligible(target_org_id) THEN
        RETURN jsonb_build_object(
            'organizations_processed', 0,
            'tasks_evaluated', 0,
            'penalties_applied', 0,
            'skipped_holiday_orgs', 0,
            'executed_at', now()
        );
    END IF;

    total_orgs := 1;
    bkk_now := timezone('Asia/Bangkok'::text, now());
    today_date := bkk_now::DATE;

    -- Read AUTO_JUDGE_CONFIG from game_configs
    BEGIN
        SELECT value::JSONB INTO auto_judge_cfg
        FROM public.game_configs
        WHERE key = 'AUTO_JUDGE_CONFIG'
        LIMIT 1;

        IF auto_judge_cfg IS NOT NULL AND auto_judge_cfg ? 'allow_holiday_penalty' THEN
            allow_holiday_penalty := COALESCE((auto_judge_cfg->>'allow_holiday_penalty')::BOOLEAN, FALSE);
        END IF;
    EXCEPTION WHEN OTHERS THEN
        allow_holiday_penalty := FALSE;
    END;

    -- Read PENALTY_RATES from game_configs
    BEGIN
        SELECT value::JSONB INTO penalty_rates_cfg
        FROM public.game_configs
        WHERE key = 'PENALTY_RATES'
        LIMIT 1;

        IF penalty_rates_cfg IS NOT NULL THEN
            IF penalty_rates_cfg ? 'HP_PENALTY_LATE' THEN
                base_penalty := GREATEST(0, ABS((penalty_rates_cfg->>'HP_PENALTY_LATE')::INT));
            END IF;
            IF penalty_rates_cfg ? 'HP_PENALTY_LATE_MULTIPLIER' THEN
                late_multiplier := GREATEST(0, ABS((penalty_rates_cfg->>'HP_PENALTY_LATE_MULTIPLIER')::INT));
            END IF;
            IF penalty_rates_cfg ? 'COIN_PENALTY_LATE_PER_DAY' THEN
                coin_penalty_per_day := GREATEST(0, ABS((penalty_rates_cfg->>'COIN_PENALTY_LATE_PER_DAY')::INT));
            END IF;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        base_penalty := 5;
        late_multiplier := 2;
        coin_penalty_per_day := 5;
    END;

    -- Org-scoped Holiday / Calendar Exception check (same rule as client useTaskJudge)
    IF NOT allow_holiday_penalty THEN
        exception_type := NULL;
        SELECT ce.type INTO exception_type
        FROM public.calendar_exceptions ce
        WHERE ce.org_id = target_org_id
          AND ce.date = today_date
        LIMIT 1;

        IF exception_type IS NOT NULL THEN
            is_holiday_day := (exception_type = 'HOLIDAY');
        ELSE
            SELECT EXISTS (
                SELECT 1
                FROM public.annual_holidays ah
                WHERE ah.org_id = target_org_id
                  AND ah.is_active = TRUE
                  AND ah.day = EXTRACT(DAY FROM today_date)::INT
                  AND ah.month = EXTRACT(MONTH FROM today_date)::INT
            ) INTO is_holiday_day;
        END IF;

        IF is_holiday_day THEN
            RETURN jsonb_build_object(
                'organizations_processed', 1,
                'tasks_evaluated', 0,
                'penalties_applied', 0,
                'skipped_holiday_orgs', 1,
                'executed_at', now()
            );
        END IF;
    END IF;

    -- Loop through all overdue tasks for this organization
    FOR task_rec IN
        SELECT t.id, t.org_id, t.title, t.status, t.end_date, t.is_unscheduled, t.assignee_ids
        FROM public.tasks t
        WHERE t.org_id = target_org_id
          AND t.end_date IS NOT NULL
          AND (timezone('Asia/Bangkok'::text, t.end_date))::DATE < today_date
          AND COALESCE(t.is_unscheduled, FALSE) = FALSE
          AND t.assignee_ids IS NOT NULL
          AND cardinality(t.assignee_ids) > 0
        ORDER BY t.end_date ASC, t.id ASC
    LOOP
        BEGIN
            norm_status := UPPER(TRIM(COALESCE(task_rec.status, '')));

            -- Skip completed, cancelled, or waiting/QC statuses
            IF norm_status IN (
                'DONE', 'COMPLETED', 'COMPLETE', 'FINISHED', 'FINAL', 'PUBLISHED',
                'APPROVED', 'APPROVE', 'PASSED', 'CANCELLED', 'CANCELED', 'WAITING'
            ) THEN
                CONTINUE;
            END IF;

            deadline_date := (timezone('Asia/Bangkok'::text, task_rec.end_date))::DATE;
            days_late := today_date - deadline_date;
            IF days_late <= 0 THEN
                CONTINUE;
            END IF;

            total_tasks := total_tasks + 1;
            progressive_hp_damage := base_penalty + (days_late * late_multiplier);
            task_label := COALESCE(NULLIF(TRIM(task_rec.title), ''), 'งาน');
            task_had_penalty := FALSE;

            -- Evaluate EVERY member in assignee_ids simultaneously for 100% team fairness
            FOR member_id IN
                SELECT DISTINCT unnest(task_rec.assignee_ids)
            LOOP
                BEGIN
                    IF member_id IS NULL THEN
                        CONTINUE;
                    END IF;

                    -- 1. Verify active, approved, non-DEATH org member
                    SELECT EXISTS (
                        SELECT 1
                        FROM public.organization_members om
                        INNER JOIN public.profiles p ON p.id = om.user_id
                        WHERE om.org_id = target_org_id
                          AND om.user_id = member_id
                          AND om.status = 'ACTIVE'
                          AND COALESCE(p.is_approved, TRUE) = TRUE
                          AND COALESCE(p.is_active, TRUE) = TRUE
                          AND COALESCE(p.status, 'ACTIVE') <> 'DEATH'
                    ) INTO is_member_eligible;

                    IF NOT is_member_eligible THEN
                        CONTINUE;
                    END IF;

                    -- 2. Individual Leave Check (Approved or Pending leave defers penalty)
                    SELECT EXISTS (
                        SELECT 1
                        FROM public.leave_requests lr
                        WHERE lr.org_id = target_org_id
                          AND lr.user_id = member_id
                          AND lr.status IN ('APPROVED', 'PENDING')
                          AND lr.type IN ('SICK', 'VACATION', 'PERSONAL', 'EMERGENCY', 'UNPAID')
                          AND lr.start_date <= today_date
                          AND lr.end_date >= today_date
                    ) INTO on_leave;

                    IF on_leave THEN
                        CONTINUE;
                    END IF;

                    -- 3. Daily Per-User Per-Task Idempotency Check
                    penalty_tag := 'LATE:' || LEFT(task_rec.id::TEXT, 8) || ':' || LEFT(member_id::TEXT, 8) || ':' || today_date::TEXT;

                    SELECT EXISTS (
                        SELECT 1
                        FROM public.game_logs gl
                        WHERE gl.org_id = target_org_id
                          AND gl.user_id = member_id
                          AND gl.action_type = 'TASK_LATE'
                          AND (
                              (gl.related_id = task_rec.id AND (timezone('Asia/Bangkok'::text, gl.created_at))::DATE = today_date)
                              OR gl.description LIKE '%' || penalty_tag || '%'
                          )
                    ) INTO already_penalized;

                    IF already_penalized THEN
                        CONTINUE;
                    END IF;

                    -- 4. Deduct HP & Coins from Profile
                    SELECT hp, max_hp, available_points, death_count, hp_depleted_at
                    INTO profile_rec
                    FROM public.profiles
                    WHERE id = member_id;

                    IF profile_rec IS NULL THEN
                        CONTINUE;
                    END IF;

                    new_hp := COALESCE(profile_rec.hp, 100) - progressive_hp_damage;
                    IF profile_rec.max_hp IS NOT NULL AND new_hp > profile_rec.max_hp THEN
                        new_hp := profile_rec.max_hp;
                    END IF;

                    new_points := GREATEST(0, COALESCE(profile_rec.available_points, 0) - coin_penalty_per_day);
                    is_death := (COALESCE(profile_rec.hp, 100) > 0 AND new_hp <= 0);
                    death_cnt := COALESCE(profile_rec.death_count, 0);
                    IF is_death THEN
                        death_cnt := death_cnt + 1;
                    END IF;

                    UPDATE public.profiles
                    SET hp = new_hp,
                        available_points = new_points,
                        death_count = death_cnt,
                        hp_depleted_at = CASE
                            WHEN new_hp <= 0 AND profile_rec.hp_depleted_at IS NULL THEN now()
                            ELSE profile_rec.hp_depleted_at
                        END
                    WHERE id = member_id;

                    IF is_death THEN
                        INSERT INTO public.game_logs (
                            org_id, user_id, action_type, xp_change, hp_change, jp_change, description
                        ) VALUES (
                            target_org_id,
                            member_id,
                            'LEVEL_DOWN',
                            0, 0, 0,
                            '💀 คุณพ่ายแพ้เนื่องจากค่าพลังชีวิต (HP) หมดลงจากบทลงโทษงานส่งล่าช้า'
                        );
                    END IF;

                    -- 5. Log TASK_LATE penalty
                    INSERT INTO public.game_logs (
                        org_id, user_id, action_type, xp_change, hp_change, jp_change, description, related_id
                    ) VALUES (
                        target_org_id,
                        member_id,
                        'TASK_LATE',
                        0,
                        -progressive_hp_damage,
                        -coin_penalty_per_day,
                        'โดนหักคะแนน! "' || task_label || '" ล่าช้า (ช้า ' || days_late || ' วัน) [' || penalty_tag || ']',
                        task_rec.id
                    );

                    -- 6. Insert Bell / Web Push / LINE Notification
                    INSERT INTO public.notifications (
                        org_id, user_id, type, title, message, is_read, link_path, related_id, line_status
                    ) VALUES (
                        target_org_id,
                        member_id,
                        'GAME_PENALTY',
                        '📉 งานส่งล่าช้า',
                        'งาน "' || task_label || '" เลยกำหนดส่งแล้ว ' || days_late || ' วัน (-' || progressive_hp_damage || ' HP, -' || coin_penalty_per_day || ' JP)',
                        FALSE,
                        'DASHBOARD',
                        task_rec.id,
                        NULL
                    );

                    task_had_penalty := TRUE;
                    total_penalties := total_penalties + 1;
                EXCEPTION WHEN OTHERS THEN
                    RAISE WARNING '[TaskLateCron] Org % Task % User % error: %',
                        target_org_id, task_rec.id, member_id, SQLERRM;
                END;
            END LOOP;

            IF task_had_penalty THEN
                UPDATE public.tasks
                SET is_penalized = TRUE,
                    last_penalized_at = now()
                WHERE id = task_rec.id;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '[TaskLateCron] Org % Task % error: %',
                target_org_id, task_rec.id, SQLERRM;
        END;
    END LOOP;

    RETURN jsonb_build_object(
        'organizations_processed', total_orgs,
        'tasks_evaluated', total_tasks,
        'penalties_applied', total_penalties,
        'skipped_holiday_orgs', skipped_holiday_orgs,
        'executed_at', now()
    );
END;
$$;

-- ============================================================================
-- 2. Dynamic Schedule Sync Based on AUTO_JUDGE_CONFIG.task_late_check_time
-- ============================================================================
CREATE OR REPLACE FUNCTION public.sync_task_late_penalty_cron_job()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    auto_judge_cfg JSONB;
    time_str TEXT := '09:00';
    bkk_time TIME := '09:00'::TIME;
    utc_ts TIMESTAMP;
    utc_hour INT;
    utc_minute INT;
    cron_expr TEXT;
BEGIN
    BEGIN
        SELECT value::JSONB INTO auto_judge_cfg
        FROM public.game_configs
        WHERE key = 'AUTO_JUDGE_CONFIG'
        LIMIT 1;

        IF auto_judge_cfg IS NOT NULL AND auto_judge_cfg ? 'task_late_check_time' THEN
            time_str := TRIM(COALESCE(auto_judge_cfg->>'task_late_check_time', '09:00'));
            IF time_str ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$' THEN
                bkk_time := time_str::TIME;
            END IF;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        bkk_time := '09:00'::TIME;
    END;

    -- Convert Asia/Bangkok time to UTC for pg_cron
    utc_ts := (CURRENT_DATE + bkk_time) AT TIME ZONE 'Asia/Bangkok' AT TIME ZONE 'UTC';
    utc_hour := EXTRACT(HOUR FROM utc_ts)::INT;
    utc_minute := EXTRACT(MINUTE FROM utc_ts)::INT;
    cron_expr := utc_minute || ' ' || utc_hour || ' * * *';

    BEGIN
        PERFORM cron.unschedule('task-late-penalty');
    EXCEPTION WHEN OTHERS THEN NULL;
    END;

    BEGIN
        PERFORM cron.schedule(
            'task-late-penalty',
            cron_expr,
            'SELECT public.task_late_penalty_cron()'
        );
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING '[SyncTaskLateCron] Failed scheduling task-late-penalty (%): %', cron_expr, SQLERRM;
    END;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_fn_sync_task_late_penalty_cron()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.key = 'AUTO_JUDGE_CONFIG' THEN
        PERFORM public.sync_task_late_penalty_cron_job();
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_task_late_penalty_cron ON public.game_configs;
CREATE TRIGGER trg_sync_task_late_penalty_cron
AFTER INSERT OR UPDATE ON public.game_configs
FOR EACH ROW
EXECUTE FUNCTION public.trg_fn_sync_task_late_penalty_cron();

-- Initial bootstrap: schedule task-late-penalty immediately (default 09:00 Asia/Bangkok)
SELECT public.sync_task_late_penalty_cron_job();
