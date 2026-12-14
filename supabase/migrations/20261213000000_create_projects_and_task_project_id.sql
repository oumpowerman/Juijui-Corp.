-- ============================================================================
-- Migration: Enterprise Multi-Tenant Projects & Project Calendar Linking
-- Creates public.projects (with org_id RLS, Soft Delete, Audit & Indexes)
-- and adds nullable project_id FK to public.tasks for unified board & alerts.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL DEFAULT public.get_active_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
    code TEXT,
    name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
    description TEXT DEFAULT '',
    category TEXT NOT NULL DEFAULT 'PRODUCT',
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED')),
    color TEXT NOT NULL DEFAULT '#4F46E5',
    owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    start_date TIMESTAMPTZ,
    target_launch_date TIMESTAMPTZ,
    is_pinned BOOLEAN NOT NULL DEFAULT false,
    version INTEGER NOT NULL DEFAULT 1,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ NULL,
    CONSTRAINT chk_projects_date_order CHECK (
        start_date IS NULL OR target_launch_date IS NULL OR target_launch_date >= start_date
    )
);

-- Indexes for high-volume (10,000+ rows) search, filtering & sorting
CREATE INDEX IF NOT EXISTS idx_projects_org_id
    ON public.projects (org_id);

CREATE INDEX IF NOT EXISTS idx_projects_org_active_list
    ON public.projects (org_id, deleted_at, is_pinned DESC, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_projects_org_category
    ON public.projects (org_id, category, deleted_at);

CREATE INDEX IF NOT EXISTS idx_projects_org_owner
    ON public.projects (org_id, owner_id)
    WHERE owner_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_projects_org_code_active
    ON public.projects (org_id, upper(trim(code)))
    WHERE code IS NOT NULL AND trim(code) <> '' AND deleted_at IS NULL;

-- Auto-update updated_at and bump version on update
CREATE OR REPLACE FUNCTION public.touch_projects_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    NEW.version = COALESCE(OLD.version, 1) + 1;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_projects_updated_at ON public.projects;
CREATE TRIGGER trg_projects_updated_at
    BEFORE UPDATE ON public.projects
    FOR EACH ROW
    EXECUTE FUNCTION public.touch_projects_updated_at();

-- Enable Multi-Tenant Row-Level Security (RLS)
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_select_projects" ON public.projects;
CREATE POLICY "tenant_isolation_select_projects" ON public.projects
    FOR SELECT TO authenticated
    USING (public.is_org_member(org_id));

DROP POLICY IF EXISTS "tenant_isolation_modify_projects" ON public.projects;
CREATE POLICY "tenant_isolation_modify_projects" ON public.projects
    FOR ALL TO authenticated
    USING (org_id = public.get_active_org_id())
    WITH CHECK (org_id = public.get_active_org_id());

-- Additive foreign key column on public.tasks for linking project milestones
ALTER TABLE public.tasks
    ADD COLUMN IF NOT EXISTS project_id UUID NULL REFERENCES public.projects(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_tasks_org_project_dates
    ON public.tasks (org_id, project_id, start_date, end_date)
    WHERE project_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tasks_project_id
    ON public.tasks (project_id)
    WHERE project_id IS NOT NULL;

-- Enable Supabase Realtime replication for public.projects if publication exists
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        IF NOT EXISTS (
            SELECT 1
            FROM pg_publication_tables
            WHERE pubname = 'supabase_realtime'
              AND schemaname = 'public'
              AND tablename = 'projects'
        ) THEN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.projects;
        END IF;
    END IF;
END $$;
