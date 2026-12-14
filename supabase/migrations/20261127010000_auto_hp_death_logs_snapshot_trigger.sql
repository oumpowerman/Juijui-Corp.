-- =================================================================================
-- 💀 AUTO HP DEATH SNAPSHOT ENGINE (100% COVERAGE FOR PG_CRON, SERVER & CLIENT)
-- =================================================================================
-- Solves:
-- 1. Automatic deaths triggered by Server / pg_cron (Attendance, Duty, Task Late)
--    incremented profiles.death_count without creating a snapshot in public.hp_death_logs.
-- 2. Snapshots previously took 10 raw game_logs (including +XP rewards) instead of
--    filtering specifically for HP deductions (hp_change < 0) since the last death.
-- 3. Multi-Tenant (org_id) isolation and automatic backfill for existing death records.
-- =================================================================================

-- 1. Ensure public.hp_death_logs exists with Multi-Tenant org_id & RLS
CREATE TABLE IF NOT EXISTS public.hp_death_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL DEFAULT public.get_active_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    death_number INT NOT NULL DEFAULT 1,
    snapshot_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
DECLARE
    v_default_org_id UUID := '00000000-0000-0000-0000-000000000001';
BEGIN
    ALTER TABLE public.hp_death_logs
        ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE DEFAULT public.get_active_org_id();

    -- Backfill NULL org_id from user's profile or default org
    UPDATE public.hp_death_logs d
    SET org_id = COALESCE(
        (SELECT p.active_org_id FROM public.profiles p WHERE p.id = d.user_id LIMIT 1),
        v_default_org_id
    )
    WHERE d.org_id IS NULL;

    CREATE INDEX IF NOT EXISTS idx_hp_death_logs_org_id ON public.hp_death_logs(org_id);
    CREATE INDEX IF NOT EXISTS idx_hp_death_logs_org_user_death ON public.hp_death_logs(org_id, user_id, death_number DESC);

    ALTER TABLE public.hp_death_logs ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "tenant_isolation_select_hp_death_logs" ON public.hp_death_logs;
    CREATE POLICY "tenant_isolation_select_hp_death_logs" ON public.hp_death_logs
        FOR SELECT TO authenticated
        USING (org_id IS NULL OR public.is_org_member(org_id));

    DROP POLICY IF EXISTS "tenant_isolation_modify_hp_death_logs" ON public.hp_death_logs;
    CREATE POLICY "tenant_isolation_modify_hp_death_logs" ON public.hp_death_logs
        FOR ALL TO authenticated
        USING (org_id = public.get_active_org_id() OR user_id = auth.uid())
        WITH CHECK (org_id = public.get_active_org_id() OR user_id = auth.uid());
END $$;

-- 2. Core Function: Capture or Refresh HP Death Snapshot in public.hp_death_logs
CREATE OR REPLACE FUNCTION public.capture_hp_death_snapshot(
    p_user_id UUID,
    p_death_number INT,
    p_org_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_default_org_id UUID := '00000000-0000-0000-0000-000000000001';
    v_org_id UUID;
    v_prev_death_at TIMESTAMPTZ;
    v_existing_id UUID;
    v_overdue_tasks JSONB := '[]'::jsonb;
    v_recent_penalties JSONB := '[]'::jsonb;
    v_stats_at_death JSONB := '{}'::jsonb;
    v_snapshot_data JSONB;
    v_profile RECORD;
BEGIN
    IF p_user_id IS NULL OR COALESCE(p_death_number, 0) <= 0 THEN
        RETURN;
    END IF;

    -- Fetch user profile stats
    SELECT id, level, xp, available_points, hp, max_hp, active_org_id
    INTO v_profile
    FROM public.profiles
    WHERE id = p_user_id;

    IF v_profile IS NULL THEN
        RETURN;
    END IF;

    -- Resolve target organization ID
    v_org_id := COALESCE(
        p_org_id,
        v_profile.active_org_id,
        (SELECT om.org_id FROM public.organization_members om WHERE om.user_id = p_user_id AND om.status = 'ACTIVE' ORDER BY om.joined_at ASC LIMIT 1),
        public.get_active_org_id(),
        v_default_org_id
    );

    -- Find previous death timestamp so we only include HP deductions from the current life cycle
    SELECT created_at
    INTO v_prev_death_at
    FROM public.hp_death_logs
    WHERE user_id = p_user_id
      AND (org_id = v_org_id OR org_id IS NULL)
      AND death_number < p_death_number
    ORDER BY death_number DESC, created_at DESC
    LIMIT 1;

    -- 1. Build overdueTasks JSONB array
    BEGIN
        SELECT COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'id', t.id,
                    'title', COALESCE(t.title, 'งานไม่มีชื่อ'),
                    'dueDate', t.end_date,
                    'delayDays', GREATEST(1, EXTRACT(DAY FROM (now() - t.end_date))::INT)
                )
            ),
            '[]'::jsonb
        )
        INTO v_overdue_tasks
        FROM public.tasks t
        WHERE (t.org_id = v_org_id OR t.org_id IS NULL)
          AND UPPER(COALESCE(t.status::TEXT, '')) NOT IN (
              'DONE', 'COMPLETED', 'COMPLETE', 'FINISHED', 'FINAL',
              'PUBLISHED', 'APPROVED', 'APPROVE', 'PASSED', 'CANCELLED', 'CANCELED', 'WAITING'
          )
          AND t.end_date IS NOT NULL
          AND t.end_date < now()
          AND (
              t.assignee_ids::TEXT LIKE '%' || p_user_id::TEXT || '%'
          );
    EXCEPTION WHEN OTHERS THEN
        v_overdue_tasks := '[]'::jsonb;
    END;

    -- 2. Build recentPenalties JSONB array (STRICTLY hp_change < 0, ordered oldest -> newest so fatal blow is last)
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'actionType', sub.action_type,
                'hpChange', sub.hp_change,
                'description', COALESCE(sub.description, sub.action_type),
                'createdAt', sub.created_at
            )
            ORDER BY sub.created_at ASC
        ),
        '[]'::jsonb
    )
    INTO v_recent_penalties
    FROM (
        SELECT gl.action_type, gl.hp_change, gl.description, gl.created_at
        FROM public.game_logs gl
        WHERE gl.user_id = p_user_id
          AND (gl.org_id = v_org_id OR gl.org_id IS NULL)
          AND gl.hp_change < 0
          AND (v_prev_death_at IS NULL OR gl.created_at > v_prev_death_at)
        ORDER BY gl.created_at DESC
        LIMIT 25
    ) sub;

    -- 3. Build statsAtDeath JSONB
    v_stats_at_death := jsonb_build_object(
        'level', COALESCE(v_profile.level, 1),
        'xp', COALESCE(v_profile.xp, 0),
        'availablePoints', COALESCE(v_profile.available_points, 0),
        'hp', COALESCE(v_profile.hp, 0),
        'maxHp', COALESCE(v_profile.max_hp, 100)
    );

    v_snapshot_data := jsonb_build_object(
        'overdueTasks', v_overdue_tasks,
        'recentPenalties', v_recent_penalties,
        'statsAtDeath', v_stats_at_death
    );

    -- 4. Upsert into public.hp_death_logs (idempotent per org_id + user_id + death_number)
    SELECT id INTO v_existing_id
    FROM public.hp_death_logs
    WHERE user_id = p_user_id
      AND death_number = p_death_number
      AND (org_id = v_org_id OR org_id IS NULL)
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_existing_id IS NOT NULL THEN
        UPDATE public.hp_death_logs
        SET org_id = COALESCE(org_id, v_org_id),
            snapshot_data = v_snapshot_data
        WHERE id = v_existing_id;
    ELSE
        INSERT INTO public.hp_death_logs (
            org_id,
            user_id,
            death_number,
            snapshot_data,
            created_at
        ) VALUES (
            v_org_id,
            p_user_id,
            p_death_number,
            v_snapshot_data,
            now()
        );
    END IF;
END;
$$;

-- 3. Trigger Function on public.profiles when death_count increases
CREATE OR REPLACE FUNCTION public.trg_fn_profiles_capture_death_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_expected_msg TEXT;
BEGIN
    IF COALESCE(NEW.death_count, 0) > COALESCE(OLD.death_count, 0) THEN
        PERFORM public.capture_hp_death_snapshot(NEW.id, NEW.death_count, NEW.active_org_id);

        -- Ensure death notification exists (idempotent check within last 60s)
        v_expected_msg := 'คุณตุยเป็นครั้งที่ ' || NEW.death_count || ' ระบบได้บันทึกประวัติความผิดพลาดไว้แล้ว';
        IF NOT EXISTS (
            SELECT 1 FROM public.notifications
            WHERE user_id = NEW.id
              AND type = 'GAME_PENALTY'
              AND message = v_expected_msg
              AND created_at >= now() - interval '60 seconds'
        ) THEN
            INSERT INTO public.notifications (
                org_id,
                user_id,
                type,
                title,
                message,
                is_read,
                link_path
            ) VALUES (
                COALESCE(NEW.active_org_id, public.get_active_org_id(), '00000000-0000-0000-0000-000000000001'::uuid),
                NEW.id,
                'GAME_PENALTY',
                '💀 HP ของคุณหมดลงแล้ว!',
                v_expected_msg,
                false,
                'DASHBOARD'
            );
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_capture_death_snapshot ON public.profiles;
CREATE TRIGGER trg_profiles_capture_death_snapshot
    AFTER UPDATE OF death_count ON public.profiles
    FOR EACH ROW
    WHEN (COALESCE(NEW.death_count, 0) > COALESCE(OLD.death_count, 0))
    EXECUTE FUNCTION public.trg_fn_profiles_capture_death_snapshot();

-- 4. Trigger Function on public.game_logs when a fatal penalty row is inserted right after profile update
-- (Handles pg_cron functions that UPDATE profiles.death_count right BEFORE inserting the penalty into game_logs)
CREATE OR REPLACE FUNCTION public.trg_fn_game_logs_refresh_recent_death_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_recent_death RECORD;
BEGIN
    IF COALESCE(NEW.hp_change, 0) < 0 THEN
        SELECT id, death_number, org_id
        INTO v_recent_death
        FROM public.hp_death_logs
        WHERE user_id = NEW.user_id
          AND created_at >= now() - interval '30 seconds'
        ORDER BY death_number DESC, created_at DESC
        LIMIT 1;

        IF v_recent_death IS NOT NULL THEN
            PERFORM public.capture_hp_death_snapshot(
                NEW.user_id,
                v_recent_death.death_number,
                COALESCE(NEW.org_id, v_recent_death.org_id)
            );
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_game_logs_refresh_recent_death_snapshot ON public.game_logs;
CREATE TRIGGER trg_game_logs_refresh_recent_death_snapshot
    AFTER INSERT ON public.game_logs
    FOR EACH ROW
    WHEN (COALESCE(NEW.hp_change, 0) < 0)
    EXECUTE FUNCTION public.trg_fn_game_logs_refresh_recent_death_snapshot();

-- 5. Backfill missing or incomplete death snapshots for existing users who already died via pg_cron
DO $$
DECLARE
    v_prof RECORD;
    v_latest_snapshot JSONB;
BEGIN
    FOR v_prof IN
        SELECT id, death_count, active_org_id
        FROM public.profiles
        WHERE COALESCE(death_count, 0) > 0
    LOOP
        SELECT snapshot_data INTO v_latest_snapshot
        FROM public.hp_death_logs
        WHERE user_id = v_prof.id
          AND death_number = v_prof.death_count
        ORDER BY created_at DESC
        LIMIT 1;

        IF v_latest_snapshot IS NULL
           OR jsonb_array_length(COALESCE(v_latest_snapshot->'recentPenalties', '[]'::jsonb)) = 0
        THEN
            PERFORM public.capture_hp_death_snapshot(v_prof.id, v_prof.death_count, v_prof.active_org_id);
        END IF;
    END LOOP;
END $$;
