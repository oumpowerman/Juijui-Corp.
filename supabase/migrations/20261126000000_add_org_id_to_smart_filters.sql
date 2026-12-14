-- Ensure smart_filters supports Multi-Tenant SaaS organization isolation (org_id + RLS)
-- Safe and idempotent for both existing and newly provisioned databases

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'smart_filters'
    ) THEN
        ALTER TABLE public.smart_filters
            ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE DEFAULT public.get_active_org_id();

        UPDATE public.smart_filters
        SET org_id = '00000000-0000-0000-0000-000000000001'::UUID
        WHERE org_id IS NULL;

        ALTER TABLE public.smart_filters
            ALTER COLUMN org_id SET NOT NULL;

        CREATE INDEX IF NOT EXISTS idx_smart_filters_org_id
            ON public.smart_filters(org_id);

        CREATE INDEX IF NOT EXISTS idx_smart_filters_org_user_id
            ON public.smart_filters(org_id, user_id);

        ALTER TABLE public.smart_filters ENABLE ROW LEVEL SECURITY;

        DROP POLICY IF EXISTS tenant_isolation_policy ON public.smart_filters;
        DROP POLICY IF EXISTS "Users can manage their own smart filters" ON public.smart_filters;

        CREATE POLICY tenant_user_isolation_smart_filters
            ON public.smart_filters
            FOR ALL
            TO authenticated
            USING (org_id = public.get_active_org_id() AND user_id = auth.uid())
            WITH CHECK (org_id = public.get_active_org_id() AND user_id = auth.uid());
    END IF;
END $$;
