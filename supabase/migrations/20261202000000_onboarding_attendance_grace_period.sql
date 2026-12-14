-- ============================================================================
-- ONBOARDING ATTENDANCE GRACE PERIOD (MULTI-TENANT PG_CRON + MASTER CONFIG)
-- ============================================================================
-- Scope:
--   1. Seed default WORK_CONFIG options (`ONBOARDING_GRACE_ENABLED = 'true'`,
--      `ONBOARDING_GRACE_DAYS = '2'`) for all existing organizations (including
--      the primary template org so `seed_organization_defaults` automatically
--      provisions them for new organizations).
--   2. Add helper `public.is_user_in_onboarding_grace_db(check_date, user_id, org_id)`
--      counting both prior non-ABSENT attendance check-in dates and elapsed
--      working days since effective start_date (excluding org holidays,
--      calendar exceptions, personal off-days, and approved full-day leaves).
--   3. Update `public.forgot_checkout_penalty_cron` and
--      `public.same_day_absent_penalty_cron` to exempt HP deduction during the
--      organization's configured Onboarding Grace Period.
-- ============================================================================

-- 1. Helper: Check if a user is within their org's Onboarding Grace Period
CREATE OR REPLACE FUNCTION public.is_user_in_onboarding_grace_db(
    check_date DATE,
    check_user_id UUID,
    check_org_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    grace_enabled_val TEXT;
    grace_days_val TEXT;
    grace_days INT := 2;
    user_start_date DATE;
    user_created_at TIMESTAMPTZ;
    effective_start DATE;
    prior_checkin_days INT := 0;
    elapsed_working_days INT := 0;
    cursor_date DATE;
    has_full_day_leave BOOLEAN := FALSE;
    safety_cnt INT := 0;
BEGIN
    IF check_date IS NULL OR check_user_id IS NULL OR check_org_id IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Read org WORK_CONFIG flags (default enabled = true, days = 2)
    SELECT label INTO grace_enabled_val
    FROM public.master_options
    WHERE org_id = check_org_id AND type = 'WORK_CONFIG' AND key = 'ONBOARDING_GRACE_ENABLED'
    LIMIT 1;

    IF LOWER(TRIM(COALESCE(grace_enabled_val, 'true'))) = 'false' THEN
        RETURN FALSE;
    END IF;

    SELECT label INTO grace_days_val
    FROM public.master_options
    WHERE org_id = check_org_id AND type = 'WORK_CONFIG' AND key = 'ONBOARDING_GRACE_DAYS'
    LIMIT 1;

    BEGIN
        grace_days := LEAST(14, GREATEST(1, COALESCE(NULLIF(TRIM(grace_days_val), '')::INT, 2)));
    EXCEPTION WHEN OTHERS THEN
        grace_days := 2;
    END;

    -- Fetch user's effective start date
    SELECT p.start_date, p.created_at
    INTO user_start_date, user_created_at
    FROM public.profiles p
    WHERE p.id = check_user_id;

    effective_start := COALESCE(
        user_start_date,
        CASE WHEN user_created_at IS NOT NULL THEN (user_created_at AT TIME ZONE 'Asia/Bangkok')::DATE ELSE NULL END
    );

    IF effective_start IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Fast exit for long-tenured users (> 60 calendar days)
    IF (check_date - effective_start) > 60 THEN
        RETURN FALSE;
    END IF;

    -- 1. Count distinct prior check-in dates strictly before check_date (excluding ABSENT)
    SELECT COUNT(DISTINCT al.date)
    INTO prior_checkin_days
    FROM public.attendance_logs al
    WHERE al.user_id = check_user_id
      AND al.date < check_date
      AND COALESCE(al.status, '') <> 'ABSENT'
      AND (al.check_in_time IS NOT NULL OR COALESCE(al.status, '') <> 'LEAVE');

    IF prior_checkin_days >= grace_days THEN
        RETURN FALSE;
    END IF;

    -- 2. Count elapsed working days from effective_start up to check_date (excluding approved full-day leaves)
    IF check_date >= effective_start THEN
        cursor_date := effective_start;
        WHILE cursor_date <= check_date AND safety_cnt < 90 LOOP
            IF public.is_working_day_org_db(cursor_date, check_user_id, check_org_id) THEN
                SELECT EXISTS (
                    SELECT 1
                    FROM public.leave_requests lr
                    WHERE lr.org_id = check_org_id
                      AND lr.user_id = check_user_id
                      AND lr.status = 'APPROVED'
                      AND COALESCE(lr.is_half_day, FALSE) = FALSE
                      AND lr.type IN ('SICK', 'VACATION', 'PERSONAL', 'EMERGENCY', 'UNPAID')
                      AND lr.start_date <= cursor_date
                      AND lr.end_date >= cursor_date
                ) INTO has_full_day_leave;

                IF NOT has_full_day_leave THEN
                    elapsed_working_days := elapsed_working_days + 1;
                    IF elapsed_working_days > grace_days THEN
                        RETURN FALSE;
                    END IF;
                END IF;
            END IF;

            cursor_date := cursor_date + 1;
            safety_cnt := safety_cnt + 1;
        END LOOP;
    END IF;

    RETURN (prior_checkin_days < grace_days AND elapsed_working_days <= grace_days);
END;
$$;

-- 2. Update Multi-Tenant Forgotten Check-Out Penalty Cron with Onboarding Grace Exemption
CREATE OR REPLACE FUNCTION public.forgot_checkout_penalty_cron(
    target_org_id UUID DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    org_rec RECORD;
    yesterday_date DATE;
    log_rec RECORD;
    has_exception_or_leave BOOLEAN;
    already_penalized BOOLEAN;
    is_onboarding_grace BOOLEAN := FALSE;
    hp_penalty INT := -10;
    rule_val JSONB;
    profile_rec RECORD;
    new_hp INT;
    is_death BOOLEAN;
    death_cnt INT;
    checkout_penalty_target_roles_val TEXT := 'BOTH';
    shifts_enabled_val TEXT := 'false';
    shifts_list_val TEXT := '';
    start_time_val TEXT := '10:00';
    mapped_shift_val TEXT := '10:00';
BEGIN
    IF target_org_id IS NULL THEN
        FOR org_rec IN
            SELECT id FROM public.organizations
            WHERE is_active = TRUE
              AND COALESCE(subscription_status, 'ACTIVE') IN ('TRIAL', 'ACTIVE', 'GRACE_PERIOD')
              AND (expires_at IS NULL OR expires_at > now())
        LOOP
            PERFORM public.forgot_checkout_penalty_cron(org_rec.id);
        END LOOP;
        RETURN;
    END IF;

    IF NOT public.is_org_cron_eligible(target_org_id) THEN
        RETURN;
    END IF;

    yesterday_date := (timezone('Asia/Bangkok'::text, now()) - '1 day'::interval)::DATE;

    BEGIN
        SELECT value::JSONB INTO rule_val
        FROM public.game_configs
        WHERE key = 'ATTENDANCE_RULES'
        LIMIT 1;

        IF rule_val IS NOT NULL AND rule_val ? 'FORGOT_CHECKOUT' AND (rule_val->'FORGOT_CHECKOUT') ? 'hp' THEN
            hp_penalty := (rule_val->'FORGOT_CHECKOUT'->>'hp')::INT;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        hp_penalty := -10;
    END;

    SELECT label INTO checkout_penalty_target_roles_val
    FROM public.master_options
    WHERE org_id = target_org_id AND type = 'WORK_CONFIG' AND key = 'CHECKOUT_PENALTY_TARGET_ROLES'
    LIMIT 1;
    checkout_penalty_target_roles_val := COALESCE(NULLIF(TRIM(checkout_penalty_target_roles_val), ''), 'BOTH');

    SELECT label INTO shifts_enabled_val
    FROM public.master_options
    WHERE org_id = target_org_id AND type = 'WORK_CONFIG' AND key = 'MULTIPLE_SHIFTS_ENABLED'
    LIMIT 1;
    shifts_enabled_val := COALESCE(LOWER(TRIM(shifts_enabled_val)), 'false');

    SELECT label INTO shifts_list_val
    FROM public.master_options
    WHERE org_id = target_org_id AND type = 'WORK_CONFIG' AND key = 'MULTIPLE_SHIFTS_LIST'
    LIMIT 1;
    shifts_list_val := COALESCE(shifts_list_val, '');

    SELECT label INTO start_time_val
    FROM public.master_options
    WHERE org_id = target_org_id AND type = 'WORK_CONFIG' AND key = 'START_TIME'
    LIMIT 1;
    start_time_val := COALESCE(NULLIF(TRIM(start_time_val), ''), '10:00');

    FOR log_rec IN
        SELECT al.id, al.user_id, al.note, al.check_in_time
        FROM public.attendance_logs al
        INNER JOIN public.organization_members om
            ON om.user_id = al.user_id
           AND om.org_id = target_org_id
           AND om.status = 'ACTIVE'
        INNER JOIN public.profiles p
            ON p.id = al.user_id
        WHERE al.org_id = target_org_id
          AND al.date = yesterday_date
          AND al.status = 'WORKING'
          AND al.check_out_time IS NULL
          AND COALESCE(p.is_approved, TRUE) = TRUE
          AND COALESCE(p.is_active, TRUE) = TRUE
          AND COALESCE(p.status, 'ACTIVE') <> 'DEATH'
          AND (
              checkout_penalty_target_roles_val = 'BOTH'
              OR (checkout_penalty_target_roles_val = 'ADMIN' AND p.role = 'ADMIN')
              OR (checkout_penalty_target_roles_val = 'MEMBER' AND COALESCE(p.role, 'MEMBER') <> 'ADMIN')
          )
    LOOP
        BEGIN
            SELECT EXISTS (
                SELECT 1
                FROM public.leave_requests lr
                WHERE lr.org_id = target_org_id
                  AND lr.user_id = log_rec.user_id
                  AND lr.status IN ('PENDING', 'APPROVED')
                  AND lr.start_date <= yesterday_date
                  AND lr.end_date >= yesterday_date
            ) INTO has_exception_or_leave;

            IF has_exception_or_leave THEN
                CONTINUE;
            END IF;

            SELECT EXISTS (
                SELECT 1
                FROM public.game_logs gl
                WHERE gl.org_id = target_org_id
                  AND gl.user_id = log_rec.user_id
                  AND gl.action_type = 'ATTENDANCE_FORGOT_CHECKOUT'
                  AND (
                      gl.related_id = log_rec.id
                      OR gl.description LIKE '%' || yesterday_date::TEXT || '%'
                  )
            ) INTO already_penalized;

            IF already_penalized THEN
                CONTINUE;
            END IF;

            -- Determine shift time for notification metadata
            IF shifts_enabled_val = 'true' AND shifts_list_val <> '' AND log_rec.check_in_time IS NOT NULL THEN
                mapped_shift_val := left(public.get_mapped_shift(log_rec.check_in_time, shifts_list_val)::text, 5);
            ELSE
                mapped_shift_val := start_time_val;
            END IF;

            -- Check Onboarding Grace Period Exemption
            is_onboarding_grace := public.is_user_in_onboarding_grace_db(yesterday_date, log_rec.user_id, target_org_id);

            IF is_onboarding_grace THEN
                UPDATE public.attendance_logs
                SET status = 'ACTION_REQUIRED',
                    note = CASE
                        WHEN note IS NULL OR note = '' THEN '[ONBOARDING_GRACE] Forgot checkout exempted during onboarding grace period'
                        ELSE note || E'\n[ONBOARDING_GRACE] Forgot checkout exempted during onboarding grace period'
                    END
                WHERE id = log_rec.id;

                INSERT INTO public.game_logs (
                    org_id, user_id, action_type, xp_change, hp_change, jp_change, description, related_id
                ) VALUES (
                    target_org_id,
                    log_rec.user_id,
                    'ATTENDANCE_FORGOT_CHECKOUT',
                    0,
                    0,
                    0,
                    'ลืมตอกบัตรออกของวันที่ ' || yesterday_date::TEXT || ' (ยกเว้นการหัก HP ช่วงปรับตัวพนักงานใหม่ 🌱)',
                    log_rec.id
                );

                INSERT INTO public.notifications (
                    org_id, user_id, type, title, message, is_read, link_path, metadata, line_status
                ) VALUES (
                    target_org_id,
                    log_rec.user_id,
                    'INFO',
                    '🌱 เตือนความจำ: ลืมตอกบัตรออกเมื่อวาน (ไม่หัก HP)',
                    'ระบบพบว่าคุณลืมตอกบัตรออกในวันที่ ' || yesterday_date::TEXT || ' แต่เนื่องจากอยู่ในช่วงปรับตัวพนักงานใหม่ ระบบจึงยกเว้นการหัก HP ให้ครับ สามารถกดส่งแก้ไขเวลาออกงานได้ในหน้าประวัติลงเวลา',
                    FALSE,
                    'ATTENDANCE',
                    jsonb_build_object(
                        'target_date', yesterday_date::TEXT,
                        'target_shift_time', mapped_shift_val,
                        'is_onboarding_grace', true
                    ),
                    NULL
                );
                CONTINUE;
            END IF;

            -- Standard Penalty Flow
            UPDATE public.attendance_logs
            SET status = 'ACTION_REQUIRED',
                note = CASE
                    WHEN note IS NULL OR note = '' THEN '[SYSTEM] Penalized for forgotten checkout'
                    ELSE note || E'\n[SYSTEM] Penalized for forgotten checkout'
                END
            WHERE id = log_rec.id;

            SELECT hp, max_hp, death_count, hp_depleted_at
            INTO profile_rec
            FROM public.profiles
            WHERE id = log_rec.user_id;

            IF profile_rec IS NOT NULL THEN
                new_hp := profile_rec.hp + hp_penalty;
                IF profile_rec.max_hp IS NOT NULL AND new_hp > profile_rec.max_hp THEN
                    new_hp := profile_rec.max_hp;
                END IF;

                is_death := (profile_rec.hp > 0 AND new_hp <= 0);
                death_cnt := COALESCE(profile_rec.death_count, 0);
                IF is_death THEN
                    death_cnt := death_cnt + 1;
                END IF;

                UPDATE public.profiles
                SET hp = new_hp,
                    death_count = death_cnt,
                    hp_depleted_at = CASE
                        WHEN new_hp <= 0 AND profile_rec.hp_depleted_at IS NULL THEN now()
                        ELSE profile_rec.hp_depleted_at
                    END
                WHERE id = log_rec.user_id;

                IF is_death THEN
                    INSERT INTO public.game_logs (
                        org_id, user_id, action_type, xp_change, hp_change, jp_change, description
                    ) VALUES (
                        target_org_id,
                        log_rec.user_id,
                        'LEVEL_DOWN',
                        0, 0, 0,
                        '💀 คุณพ่ายแพ้เนื่องจากค่าพลังชีวิต (HP) หมดลงจากบทลงโทษลืมตอกบัตรออก'
                    );
                END IF;
            END IF;

            INSERT INTO public.game_logs (
                org_id, user_id, action_type, xp_change, hp_change, jp_change, description, related_id
            ) VALUES (
                target_org_id,
                log_rec.user_id,
                'ATTENDANCE_FORGOT_CHECKOUT',
                0,
                hp_penalty,
                0,
                'ลืมตอกบัตรออกของวันที่ ' || yesterday_date::TEXT || ' ระบบได้ทำการหักคะแนนอัตโนมัติ',
                log_rec.id
            );

            INSERT INTO public.notifications (
                org_id, user_id, type, title, message, is_read, link_path, metadata, line_status
            ) VALUES (
                target_org_id,
                log_rec.user_id,
                'OVERDUE',
                '🛠️ แจ้งเตือน: ลืมบันทึกเวลาออกงานเมื่อวาน!',
                'ระบบพบบันทึกเวลาของวันที่ ' || yesterday_date::TEXT || ' ค้างโดยไม่มีเวลาออก กรุณาส่งคำขอแก้ไขเวลา (Forgot Checkout) ภายในวันนี้ เพื่อรักษาแต้มและกู้คืน HP ของคุณกลับมานะครับ',
                FALSE,
                'ATTENDANCE',
                jsonb_build_object(
                    'target_date', yesterday_date::TEXT,
                    'target_shift_time', mapped_shift_val,
                    'is_penalty_alert', true
                ),
                NULL
            );
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '[ForgotCheckoutCron] Org % User % error: %', target_org_id, log_rec.user_id, SQLERRM;
        END;
    END LOOP;
END;
$$;

-- 3. Update Multi-Tenant Absent Penalty Cron with Onboarding Grace Exemption
CREATE OR REPLACE FUNCTION public.same_day_absent_penalty_cron(
    target_org_id UUID DEFAULT NULL,
    check_mode TEXT DEFAULT 'AUTO'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    org_rec RECORD;
    today_date DATE;
    yesterday_date DATE;
    dates_to_check DATE[];
    check_date DATE;
    absent_penalty_enabled_val TEXT := 'false';
    absent_penalty_target_roles_val TEXT := 'BOTH';
    admin_absent_penalty_enabled_val TEXT := 'false';
    hp_penalty INT := -20;
    rule_val JSONB;
    profile_rec RECORD;
    has_attendance_log BOOLEAN;
    leave_status_val TEXT;
    leave_type_val TEXT;
    already_penalized BOOLEAN;
    already_warned_pending BOOLEAN;
    is_admin_exempt BOOLEAN;
    is_onboarding_grace BOOLEAN := FALSE;
    new_log_id UUID;
    new_hp INT;
    is_death BOOLEAN;
    death_cnt INT;
BEGIN
    IF target_org_id IS NULL THEN
        FOR org_rec IN
            SELECT id FROM public.organizations
            WHERE is_active = TRUE
              AND COALESCE(subscription_status, 'ACTIVE') IN ('TRIAL', 'ACTIVE', 'GRACE_PERIOD')
              AND (expires_at IS NULL OR expires_at > now())
        LOOP
            PERFORM public.same_day_absent_penalty_cron(org_rec.id, check_mode);
        END LOOP;
        RETURN;
    END IF;

    IF NOT public.is_org_cron_eligible(target_org_id) THEN
        RETURN;
    END IF;

    today_date := (timezone('Asia/Bangkok'::text, now()))::DATE;
    yesterday_date := today_date - 1;

    SELECT label INTO absent_penalty_enabled_val
    FROM public.master_options
    WHERE org_id = target_org_id AND type = 'WORK_CONFIG' AND key = 'ABSENT_PENALTY_ENABLED'
    LIMIT 1;
    absent_penalty_enabled_val := COALESCE(LOWER(TRIM(absent_penalty_enabled_val)), 'false');

    SELECT label INTO absent_penalty_target_roles_val
    FROM public.master_options
    WHERE org_id = target_org_id AND type = 'WORK_CONFIG' AND key = 'ABSENT_PENALTY_TARGET_ROLES'
    LIMIT 1;
    absent_penalty_target_roles_val := COALESCE(NULLIF(TRIM(absent_penalty_target_roles_val), ''), 'BOTH');

    SELECT label INTO admin_absent_penalty_enabled_val
    FROM public.master_options
    WHERE org_id = target_org_id AND type = 'WORK_CONFIG' AND key = 'ADMIN_ABSENT_PENALTY_ENABLED'
    LIMIT 1;
    admin_absent_penalty_enabled_val := COALESCE(LOWER(TRIM(admin_absent_penalty_enabled_val)), 'false');

    IF check_mode = 'YESTERDAY_ONLY' THEN
        dates_to_check := ARRAY[yesterday_date];
    ELSIF check_mode = 'TODAY_AND_YESTERDAY' OR absent_penalty_enabled_val = 'true' THEN
        dates_to_check := ARRAY[yesterday_date, today_date];
    ELSE
        dates_to_check := ARRAY[yesterday_date];
    END IF;

    BEGIN
        SELECT value::JSONB INTO rule_val
        FROM public.game_configs
        WHERE key = 'ATTENDANCE_RULES'
        LIMIT 1;

        IF rule_val IS NOT NULL AND rule_val ? 'ABSENT' AND (rule_val->'ABSENT') ? 'hp' THEN
            hp_penalty := (rule_val->'ABSENT'->>'hp')::INT;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        hp_penalty := -20;
    END;

    FOR profile_rec IN
        SELECT p.id, p.hp, p.max_hp, p.death_count, p.hp_depleted_at, p.full_name, p.role
        FROM public.organization_members om
        INNER JOIN public.profiles p ON p.id = om.user_id
        WHERE om.org_id = target_org_id
          AND om.status = 'ACTIVE'
          AND COALESCE(p.is_approved, TRUE) = TRUE
          AND COALESCE(p.is_active, TRUE) = TRUE
          AND COALESCE(p.status, 'ACTIVE') <> 'DEATH'
          AND (
              absent_penalty_target_roles_val = 'BOTH'
              OR (absent_penalty_target_roles_val = 'ADMIN' AND p.role = 'ADMIN')
              OR (absent_penalty_target_roles_val = 'MEMBER' AND COALESCE(p.role, 'MEMBER') <> 'ADMIN')
          )
    LOOP
        is_admin_exempt := (profile_rec.role = 'ADMIN' AND admin_absent_penalty_enabled_val <> 'true');

        FOREACH check_date IN ARRAY dates_to_check
        LOOP
            BEGIN
                IF NOT public.is_working_day_org_db(check_date, profile_rec.id, target_org_id) THEN
                    CONTINUE;
                END IF;

                -- Skip absent penalty during employee's Onboarding Grace Period
                is_onboarding_grace := public.is_user_in_onboarding_grace_db(check_date, profile_rec.id, target_org_id);
                IF is_onboarding_grace THEN
                    CONTINUE;
                END IF;

                SELECT EXISTS (
                    SELECT 1
                    FROM public.attendance_logs al
                    WHERE al.user_id = profile_rec.id
                      AND al.date = check_date
                ) INTO has_attendance_log;

                IF has_attendance_log THEN
                    CONTINUE;
                END IF;

                leave_status_val := NULL;
                leave_type_val := NULL;
                SELECT lr.status, lr.type
                INTO leave_status_val, leave_type_val
                FROM public.leave_requests lr
                WHERE lr.org_id = target_org_id
                  AND lr.user_id = profile_rec.id
                  AND lr.status IN ('APPROVED', 'PENDING')
                  AND lr.start_date <= check_date
                  AND lr.end_date >= check_date
                ORDER BY CASE WHEN lr.status = 'APPROVED' THEN 0 ELSE 1 END
                LIMIT 1;

                IF leave_status_val = 'APPROVED' THEN
                    CONTINUE;
                END IF;

                IF leave_status_val = 'PENDING' THEN
                    IF NOT is_admin_exempt AND leave_type_val IN ('SICK', 'VACATION', 'PERSONAL', 'EMERGENCY', 'UNPAID') THEN
                        SELECT EXISTS (
                            SELECT 1 FROM public.notifications n
                            WHERE n.org_id = target_org_id
                              AND n.user_id = profile_rec.id
                              AND n.type = 'INFO'
                              AND (
                                  n.metadata->>'pending_absent_check_date' = check_date::TEXT
                                  OR n.message LIKE '%' || check_date::TEXT || '%'
                              )
                        ) INTO already_warned_pending;

                        IF NOT already_warned_pending THEN
                            INSERT INTO public.notifications (
                                org_id, user_id, type, title, message, is_read, link_path, metadata, line_status
                            ) VALUES (
                                target_org_id,
                                profile_rec.id,
                                'INFO',
                                '⏳ รอดำเนินการ: ใบลาค้างตรวจสอบ',
                                'วันที่ ' || check_date::TEXT || ' ระบบตรวจพบว่าคุณยังไม่มีการลงเวลา แต่มีการส่งใบลาค้างไว้ ระบบจะระงับการหักคะแนนชั่วคราวจนกว่าหัวหน้าจะพิจารณา',
                                FALSE,
                                'LEAVE',
                                jsonb_build_object('pending_absent_check_date', check_date::TEXT),
                                NULL
                            );
                        END IF;
                    END IF;
                    CONTINUE;
                END IF;

                SELECT EXISTS (
                    SELECT 1
                    FROM public.game_logs gl
                    WHERE gl.user_id = profile_rec.id
                      AND gl.org_id = target_org_id
                      AND gl.action_type = 'ATTENDANCE_ABSENT'
                      AND gl.description LIKE '%' || check_date::TEXT || '%'
                ) INTO already_penalized;

                IF already_penalized THEN
                    CONTINUE;
                END IF;

                new_log_id := NULL;
                INSERT INTO public.attendance_logs (
                    org_id, user_id, date, status, work_type, note
                ) VALUES (
                    target_org_id,
                    profile_rec.id,
                    check_date,
                    'ABSENT',
                    'ABSENT',
                    CASE
                        WHEN check_date = today_date THEN '[SYSTEM] Auto-penalized for same-day absence (pg_cron)'
                        ELSE '[SYSTEM] Auto-marked as Absent for previous working day (pg_cron)'
                    END
                )
                ON CONFLICT (user_id, date) DO NOTHING
                RETURNING id INTO new_log_id;

                IF new_log_id IS NULL THEN
                    CONTINUE;
                END IF;

                IF is_admin_exempt THEN
                    CONTINUE;
                END IF;

                SELECT hp, max_hp, death_count, hp_depleted_at
                INTO profile_rec.hp, profile_rec.max_hp, profile_rec.death_count, profile_rec.hp_depleted_at
                FROM public.profiles
                WHERE id = profile_rec.id;

                new_hp := profile_rec.hp + hp_penalty;
                IF profile_rec.max_hp IS NOT NULL AND new_hp > profile_rec.max_hp THEN
                    new_hp := profile_rec.max_hp;
                END IF;

                is_death := (profile_rec.hp > 0 AND new_hp <= 0);
                death_cnt := COALESCE(profile_rec.death_count, 0);
                IF is_death THEN
                    death_cnt := death_cnt + 1;
                END IF;

                UPDATE public.profiles
                SET hp = new_hp,
                    death_count = death_cnt,
                    hp_depleted_at = CASE
                        WHEN new_hp <= 0 AND profile_rec.hp_depleted_at IS NULL THEN now()
                        ELSE profile_rec.hp_depleted_at
                    END
                WHERE id = profile_rec.id;

                IF is_death THEN
                    INSERT INTO public.game_logs (
                        org_id, user_id, action_type, xp_change, hp_change, jp_change, description
                    ) VALUES (
                        target_org_id,
                        profile_rec.id,
                        'LEVEL_DOWN',
                        0, 0, 0,
                        '💀 คุณพ่ายแพ้เนื่องจากค่าพลังชีวิต (HP) หมดลงจากบทลงโทษขาดงาน'
                    );
                END IF;

                INSERT INTO public.game_logs (
                    org_id, user_id, action_type, xp_change, hp_change, jp_change, description, related_id
                ) VALUES (
                    target_org_id,
                    profile_rec.id,
                    'ATTENDANCE_ABSENT',
                    0,
                    hp_penalty,
                    0,
                    'ขาดงานของวันที่ ' || check_date::TEXT || ' ระบบได้ทำการหักคะแนนอัตโนมัติ',
                    new_log_id
                );

                INSERT INTO public.notifications (
                    org_id, user_id, type, title, message, is_read, link_path, line_status
                ) VALUES (
                    target_org_id,
                    profile_rec.id,
                    'DANGER',
                    CASE
                        WHEN check_date = today_date THEN '🔴 แจ้งเตือน: พบการขาดงานในระบบวันนี้!'
                        ELSE '🔴 แจ้งเตือน: พบการขาดงานเมื่อวันที่ ' || check_date::TEXT
                    END,
                    'ระบบไม่พบการลงเวลาทำงานและคำขอลาของคุณในวันที่ ' || check_date::TEXT || ' จึงบันทึกสถานะขาดงานและดำเนินการหัก HP ตามกติกาขององค์กร',
                    FALSE,
                    'ATTENDANCE',
                    NULL
                );
            EXCEPTION WHEN OTHERS THEN
                RAISE WARNING '[AbsentCron] Org % User % Date % error: %', target_org_id, profile_rec.id, check_date, SQLERRM;
            END;
        END LOOP;
    END LOOP;
END;
$$;

-- 4. Backfill ONBOARDING_GRACE_ENABLED & ONBOARDING_GRACE_DAYS into all organizations
--    (including template org 00000000-0000-0000-0000-000000000001 so new orgs inherit via seed_organization_defaults)
DO $$
DECLARE
    org_rec RECORD;
BEGIN
    FOR org_rec IN SELECT id FROM public.organizations
    LOOP
        INSERT INTO public.master_options (org_id, type, key, label, color, is_active, sort_order, description)
        VALUES
            (org_rec.id, 'WORK_CONFIG', 'ONBOARDING_GRACE_ENABLED', 'true', '', true, 30, 'เปิดใช้งานช่วงผ่อนผันพนักงานใหม่ (ยกเว้นการหัก HP จากการลงเวลา)'),
            (org_rec.id, 'WORK_CONFIG', 'ONBOARDING_GRACE_DAYS', '2', '', true, 31, 'จำนวนวันทำงานแรกที่ยกเว้นโทษการลงเวลาสำหรับพนักงานใหม่')
        ON CONFLICT (org_id, type, key) DO NOTHING;
    END LOOP;
END;
$$;
