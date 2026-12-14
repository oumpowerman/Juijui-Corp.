-- =================================================================================
-- 🛠️ FIX: RLS ON user_screens (42501), MISSING updated_at (42703) & dashboard_configs.org_id
-- =================================================================================
-- Resolves high-frequency PostgreSQL log errors observed in Supabase Observability:
-- 1. 42501: new row violates row-level security policy for table "user_screens"
-- 2. 42703: column "updated_at" does not exist (triggered by notify_web_push_on_insert
--    on public.master_options and client queries on smart_filters / tasks / meeting_logs)
-- 3. 42703: column dashboard_configs.org_id does not exist
-- =================================================================================

-- 1. Fix RLS Policy on public.user_screens (2-screen session limit is user-scoped, not org-scoped)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'user_screens'
    ) THEN
        ALTER TABLE public.user_screens ALTER COLUMN org_id DROP NOT NULL;

        DROP POLICY IF EXISTS "tenant_isolation_policy" ON public.user_screens;
        DROP POLICY IF EXISTS "tenant_isolation_select_user_screens" ON public.user_screens;
        DROP POLICY IF EXISTS "tenant_isolation_modify_user_screens" ON public.user_screens;
        DROP POLICY IF EXISTS "user_screens_owner_policy" ON public.user_screens;
        DROP POLICY IF EXISTS "Users can manage their own screen sessions" ON public.user_screens;

        ALTER TABLE public.user_screens ENABLE ROW LEVEL SECURITY;

        CREATE POLICY "user_screens_owner_policy" ON public.user_screens
            FOR ALL TO authenticated
            USING (user_id = auth.uid())
            WITH CHECK (user_id = auth.uid());
    END IF;
END $$;

-- 2. Ensure updated_at column exists on tables queried or ordered by updated_at
ALTER TABLE IF EXISTS public.master_options ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE IF EXISTS public.smart_filters ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE IF EXISTS public.tasks ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE IF EXISTS public.contents ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE IF EXISTS public.meeting_logs ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE IF EXISTS public.channel_groups ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- 3. Harden public.notify_web_push_on_insert() so it never fails with 42703 on master_options
CREATE OR REPLACE FUNCTION public.notify_web_push_on_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_app_url TEXT;
    v_webhook_url TEXT;
    v_payload JSONB;
BEGIN
    -- Safely resolve APP_URL configured for this organization (or global fallback)
    BEGIN
        SELECT TRIM(BOTH '/' FROM label) INTO v_app_url
        FROM public.master_options
        WHERE type = 'MASTER_DATA_CONFIG'
          AND key = 'APP_URL'
          AND label IS NOT NULL
          AND TRIM(label) <> ''
        ORDER BY
          CASE WHEN org_id = NEW.org_id THEN 0 ELSE 1 END,
          id DESC
        LIMIT 1;
    EXCEPTION WHEN OTHERS THEN
        v_app_url := NULL;
    END;

    IF v_app_url IS NULL OR v_app_url = '' OR v_app_url NOT LIKE 'http%' THEN
        v_app_url := 'https://juijui-corp.vercel.app';
    END IF;

    v_webhook_url := v_app_url || '/api/push/webhook';
    v_payload := jsonb_build_object(
        'type', 'INSERT',
        'table', 'notifications',
        'record', row_to_json(NEW)::jsonb
    );

    -- Fire non-blocking HTTP POST via pg_net (wrapped in exception block so DB insert never fails)
    BEGIN
        PERFORM net.http_post(
            url := v_webhook_url,
            headers := '{"Content-Type": "application/json", "x-webhook-source": "pg_net_trigger"}'::jsonb,
            body := v_payload
        );
    EXCEPTION WHEN OTHERS THEN
        NULL;
    END;

    RETURN NEW;
END;
$$;

-- 4. Add org_id column, index, and tenant RLS policy to public.dashboard_configs
DO $$
DECLARE
    v_default_org_id UUID := '00000000-0000-0000-0000-000000000001';
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'dashboard_configs'
    ) THEN
        ALTER TABLE public.dashboard_configs
            ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE DEFAULT public.get_active_org_id();

        UPDATE public.dashboard_configs
        SET org_id = v_default_org_id
        WHERE org_id IS NULL;

        CREATE INDEX IF NOT EXISTS idx_dashboard_configs_org_id ON public.dashboard_configs(org_id);

        ALTER TABLE public.dashboard_configs ENABLE ROW LEVEL SECURITY;

        DROP POLICY IF EXISTS "tenant_isolation_select_dashboard_configs" ON public.dashboard_configs;
        CREATE POLICY "tenant_isolation_select_dashboard_configs" ON public.dashboard_configs
            FOR SELECT TO authenticated
            USING (org_id IS NULL OR public.is_org_member(org_id));

        DROP POLICY IF EXISTS "tenant_isolation_modify_dashboard_configs" ON public.dashboard_configs;
        CREATE POLICY "tenant_isolation_modify_dashboard_configs" ON public.dashboard_configs
            FOR ALL TO authenticated
            USING (org_id = public.get_active_org_id())
            WITH CHECK (org_id = public.get_active_org_id());
    END IF;
END $$;
