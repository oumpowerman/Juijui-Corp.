-- ============================================================================
-- Migration: Flexible Multi-Industry Project OS (Workstreams, Checklists & Custom Specs)
-- Purpose:
--   Self-contained, idempotent migration (safe even if 20261213030000 was not run first):
--   1. Ensures workstream & checklist_items columns exist on public.tasks with
--      flexible non-empty key constraint (supports physical & custom org workstreams).
--   2. Ensures project_id, phase_id & workstream columns exist on public.contents
--      with flexible workstream constraint & composite indexes.
--   3. Adds flexible custom_specs JSONB array column on public.projects for
--      industry-specific attributes (SKU, MOQ, Factory, FDA No., Domain, etc.).
-- Note: Additive, idempotent, zero-downtime migration.
-- ============================================================================

-- 1. public.tasks: ensure workstream + checklist_items columns & flexible constraint
ALTER TABLE public.tasks
    ADD COLUMN IF NOT EXISTS workstream TEXT NOT NULL DEFAULT 'GENERAL',
    ADD COLUMN IF NOT EXISTS checklist_items JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.tasks
    DROP CONSTRAINT IF EXISTS chk_tasks_workstream;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_tasks_workstream_key'
    ) THEN
        ALTER TABLE public.tasks
            ADD CONSTRAINT chk_tasks_workstream_key
            CHECK (length(trim(workstream)) > 0 AND length(workstream) <= 64);
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'tasks'
          AND column_name = 'project_id'
    ) THEN
        CREATE INDEX IF NOT EXISTS idx_tasks_org_project_workstream
            ON public.tasks (org_id, project_id, workstream)
            WHERE project_id IS NOT NULL;
    END IF;
END $$;

-- 2. public.contents: ensure project_id, phase_id & workstream columns & flexible constraint
ALTER TABLE public.contents
    ADD COLUMN IF NOT EXISTS workstream TEXT NOT NULL DEFAULT 'CONTENT_ADS';

DO $$
BEGIN
    IF to_regclass('public.projects') IS NOT NULL THEN
        ALTER TABLE public.contents
            ADD COLUMN IF NOT EXISTS project_id UUID NULL REFERENCES public.projects(id) ON DELETE SET NULL;
    ELSE
        ALTER TABLE public.contents
            ADD COLUMN IF NOT EXISTS project_id UUID NULL;
    END IF;

    IF to_regclass('public.project_phases') IS NOT NULL THEN
        ALTER TABLE public.contents
            ADD COLUMN IF NOT EXISTS phase_id UUID NULL REFERENCES public.project_phases(id) ON DELETE SET NULL;
    ELSE
        ALTER TABLE public.contents
            ADD COLUMN IF NOT EXISTS phase_id UUID NULL;
    END IF;
END $$;

ALTER TABLE public.contents
    DROP CONSTRAINT IF EXISTS chk_contents_workstream;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_contents_workstream_key'
    ) THEN
        ALTER TABLE public.contents
            ADD CONSTRAINT chk_contents_workstream_key
            CHECK (length(trim(workstream)) > 0 AND length(workstream) <= 64);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_contents_org_project_dates
    ON public.contents (org_id, project_id, start_date)
    WHERE project_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_contents_project_id
    ON public.contents (project_id)
    WHERE project_id IS NOT NULL;

-- 3. public.projects: add flexible custom_specs JSONB array column
DO $$
BEGIN
    IF to_regclass('public.projects') IS NOT NULL THEN
        ALTER TABLE public.projects
            ADD COLUMN IF NOT EXISTS custom_specs JSONB NOT NULL DEFAULT '[]'::jsonb;

        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint WHERE conname = 'chk_projects_custom_specs_array'
        ) THEN
            ALTER TABLE public.projects
                ADD CONSTRAINT chk_projects_custom_specs_array
                CHECK (jsonb_typeof(custom_specs) = 'array');
        END IF;
    END IF;
END $$;
