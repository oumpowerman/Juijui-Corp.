-- Additive Migration: Per-user Revision Acknowledgment for Quality Gate (`task_reviews`)
-- Multi-Tenant Safe: Inherits existing org_id RLS policies on public.task_reviews

ALTER TABLE public.task_reviews
    ADD COLUMN IF NOT EXISTS acknowledged_by UUID[] NOT NULL DEFAULT '{}';

ALTER TABLE public.task_reviews
    ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ NULL;

-- Composite index to accelerate org-scoped latest-round revision lookups for badges & dashboards
CREATE INDEX IF NOT EXISTS idx_task_reviews_org_status_round
    ON public.task_reviews (org_id, status, round DESC);

-- GIN index for fast membership checks on acknowledged_by
CREATE INDEX IF NOT EXISTS idx_task_reviews_acknowledged_by
    ON public.task_reviews USING GIN (acknowledged_by);
