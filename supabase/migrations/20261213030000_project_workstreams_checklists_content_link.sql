-- ============================================================================
-- Migration: Project Workstreams, Task Sub-Checklists & Content-Project Link
-- 1. Adds workstream & checklist_items JSONB to public.tasks
-- 2. Adds project_id, phase_id & workstream to public.contents
-- 3. Adds composite indexes for fast tenant-scoped calendar & pipeline queries
-- ============================================================================

-- 1. Additive Columns on public.tasks
ALTER TABLE public.tasks
    ADD COLUMN IF NOT EXISTS workstream TEXT NOT NULL DEFAULT 'GENERAL',
    ADD COLUMN IF NOT EXISTS checklist_items JSONB NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_tasks_workstream') THEN
        ALTER TABLE public.tasks
            ADD CONSTRAINT chk_tasks_workstream
            CHECK (workstream IN ('GENERAL', 'BRAND_DESIGN', 'TECH_DEV', 'QA_PAYMENT', 'CONTENT_ADS', 'OPS_LAUNCH'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tasks_org_project_workstream
    ON public.tasks (org_id, project_id, workstream)
    WHERE project_id IS NOT NULL;

-- 2. Additive Columns on public.contents for linking Content & Ads to Projects
ALTER TABLE public.contents
    ADD COLUMN IF NOT EXISTS project_id UUID NULL REFERENCES public.projects(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS phase_id UUID NULL REFERENCES public.project_phases(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS workstream TEXT NOT NULL DEFAULT 'CONTENT_ADS';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_contents_workstream') THEN
        ALTER TABLE public.contents
            ADD CONSTRAINT chk_contents_workstream
            CHECK (workstream IN ('GENERAL', 'BRAND_DESIGN', 'TECH_DEV', 'QA_PAYMENT', 'CONTENT_ADS', 'OPS_LAUNCH'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_contents_org_project_dates
    ON public.contents (org_id, project_id, start_date)
    WHERE project_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_contents_project_id
    ON public.contents (project_id)
    WHERE project_id IS NOT NULL;
