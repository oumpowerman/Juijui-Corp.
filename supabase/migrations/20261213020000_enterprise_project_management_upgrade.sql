-- ============================================================================
-- Migration: Enterprise Project Management Upgrade (Multi-Tenant SaaS)
-- 1. Adds Enterprise portfolio/health/budget/client/vendor/links fields to public.projects
-- 2. Creates normalized multi-tenant tables:
--    - public.project_phases
--    - public.project_members
--    - public.project_expenses
--    - public.project_templates
-- 3. Adds phase_id, depends_on_task_id, is_milestone to public.tasks
-- 4. Enforces org_id RLS, Audit Columns, Soft Deletes, and Composite Indexes
-- ============================================================================

-- 1. Additive Columns on public.projects
ALTER TABLE public.projects
    ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'MEDIUM',
    ADD COLUMN IF NOT EXISTS health_status TEXT NOT NULL DEFAULT 'ON_TRACK',
    ADD COLUMN IF NOT EXISTS budget_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'THB',
    ADD COLUMN IF NOT EXISTS client_id UUID NULL,
    ADD COLUMN IF NOT EXISTS client_name TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS vendor_name TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS vendor_contact TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS external_links JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS progress_override INTEGER NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_projects_priority') THEN
        ALTER TABLE public.projects
            ADD CONSTRAINT chk_projects_priority
            CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT'));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_projects_health_status') THEN
        ALTER TABLE public.projects
            ADD CONSTRAINT chk_projects_health_status
            CHECK (health_status IN ('ON_TRACK', 'AT_RISK', 'DELAYED'));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_projects_budget_nonneg') THEN
        ALTER TABLE public.projects
            ADD CONSTRAINT chk_projects_budget_nonneg
            CHECK (budget_amount >= 0);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_projects_progress_override') THEN
        ALTER TABLE public.projects
            ADD CONSTRAINT chk_projects_progress_override
            CHECK (progress_override IS NULL OR (progress_override >= 0 AND progress_override <= 100));
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'clients'
    ) AND NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_projects_client_id'
    ) THEN
        ALTER TABLE public.projects
            ADD CONSTRAINT fk_projects_client_id
            FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_projects_org_health_priority
    ON public.projects (org_id, deleted_at, health_status, priority, target_launch_date);

-- 2. public.project_phases
CREATE TABLE IF NOT EXISTS public.project_phases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL DEFAULT public.get_active_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
    sort_order INTEGER NOT NULL DEFAULT 0,
    target_date TIMESTAMPTZ NULL,
    status TEXT NOT NULL DEFAULT 'NOT_STARTED' CHECK (status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED')),
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_project_phases_org_project_order
    ON public.project_phases (org_id, project_id, deleted_at, sort_order);

CREATE INDEX IF NOT EXISTS idx_project_phases_project_id
    ON public.project_phases (project_id);

DROP TRIGGER IF EXISTS trg_project_phases_updated_at ON public.project_phases;
CREATE TRIGGER trg_project_phases_updated_at
    BEFORE UPDATE ON public.project_phases
    FOR EACH ROW
    EXECUTE FUNCTION public.touch_projects_updated_at();

ALTER TABLE public.project_phases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_select_project_phases" ON public.project_phases;
CREATE POLICY "tenant_isolation_select_project_phases" ON public.project_phases
    FOR SELECT TO authenticated
    USING (public.is_org_member(org_id));

DROP POLICY IF EXISTS "tenant_isolation_modify_project_phases" ON public.project_phases;
CREATE POLICY "tenant_isolation_modify_project_phases" ON public.project_phases
    FOR ALL TO authenticated
    USING (org_id = public.get_active_org_id())
    WITH CHECK (org_id = public.get_active_org_id());

-- 3. public.project_members
CREATE TABLE IF NOT EXISTS public.project_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL DEFAULT public.get_active_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'MEMBER' CHECK (role IN ('LEAD', 'MEMBER', 'REVIEWER', 'OBSERVER')),
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_project_members_project_user UNIQUE (project_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_project_members_org_project
    ON public.project_members (org_id, project_id);

CREATE INDEX IF NOT EXISTS idx_project_members_user_id
    ON public.project_members (user_id);

ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_select_project_members" ON public.project_members;
CREATE POLICY "tenant_isolation_select_project_members" ON public.project_members
    FOR SELECT TO authenticated
    USING (public.is_org_member(org_id));

DROP POLICY IF EXISTS "tenant_isolation_modify_project_members" ON public.project_members;
CREATE POLICY "tenant_isolation_modify_project_members" ON public.project_members
    FOR ALL TO authenticated
    USING (org_id = public.get_active_org_id())
    WITH CHECK (org_id = public.get_active_org_id());

-- 4. public.project_expenses
CREATE TABLE IF NOT EXISTS public.project_expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL DEFAULT public.get_active_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
    category TEXT NOT NULL DEFAULT 'OTHER',
    amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
    expense_type TEXT NOT NULL DEFAULT 'PAID' CHECK (expense_type IN ('PLANNED', 'COMMITTED', 'PAID')),
    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
    vendor_name TEXT NOT NULL DEFAULT '',
    receipt_url TEXT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_project_expenses_org_project_date
    ON public.project_expenses (org_id, project_id, deleted_at, expense_date DESC);

CREATE INDEX IF NOT EXISTS idx_project_expenses_project_id
    ON public.project_expenses (project_id);

ALTER TABLE public.project_expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_select_project_expenses" ON public.project_expenses;
CREATE POLICY "tenant_isolation_select_project_expenses" ON public.project_expenses
    FOR SELECT TO authenticated
    USING (public.is_org_member(org_id));

DROP POLICY IF EXISTS "tenant_isolation_modify_project_expenses" ON public.project_expenses;
CREATE POLICY "tenant_isolation_modify_project_expenses" ON public.project_expenses
    FOR ALL TO authenticated
    USING (org_id = public.get_active_org_id())
    WITH CHECK (org_id = public.get_active_org_id());

-- 5. public.project_templates
CREATE TABLE IF NOT EXISTS public.project_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL DEFAULT public.get_active_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
    description TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'PRODUCT',
    default_color TEXT NOT NULL DEFAULT '#A78BFA',
    template_payload JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_project_templates_org_active
    ON public.project_templates (org_id, deleted_at, updated_at DESC);

ALTER TABLE public.project_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_select_project_templates" ON public.project_templates;
CREATE POLICY "tenant_isolation_select_project_templates" ON public.project_templates
    FOR SELECT TO authenticated
    USING (public.is_org_member(org_id));

DROP POLICY IF EXISTS "tenant_isolation_modify_project_templates" ON public.project_templates;
CREATE POLICY "tenant_isolation_modify_project_templates" ON public.project_templates
    FOR ALL TO authenticated
    USING (org_id = public.get_active_org_id())
    WITH CHECK (org_id = public.get_active_org_id());

-- 6. Additive Columns on public.tasks for Phase & Dependency Linking
ALTER TABLE public.tasks
    ADD COLUMN IF NOT EXISTS phase_id UUID NULL REFERENCES public.project_phases(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS depends_on_task_id UUID NULL REFERENCES public.tasks(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS is_milestone BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_tasks_no_self_dependency') THEN
        ALTER TABLE public.tasks
            ADD CONSTRAINT chk_tasks_no_self_dependency
            CHECK (depends_on_task_id IS NULL OR depends_on_task_id <> id);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tasks_org_project_phase
    ON public.tasks (org_id, project_id, phase_id)
    WHERE project_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tasks_depends_on
    ON public.tasks (depends_on_task_id)
    WHERE depends_on_task_id IS NOT NULL;

-- 7. Realtime publication (if enabled)
DO $$
DECLARE
    tbl TEXT;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        FOREACH tbl IN ARRAY ARRAY['project_phases', 'project_members', 'project_expenses', 'project_templates']
        LOOP
            IF NOT EXISTS (
                SELECT 1
                FROM pg_publication_tables
                WHERE pubname = 'supabase_realtime'
                  AND schemaname = 'public'
                  AND tablename = tbl
            ) THEN
                EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
            END IF;
        END LOOP;
    END IF;
END $$;
