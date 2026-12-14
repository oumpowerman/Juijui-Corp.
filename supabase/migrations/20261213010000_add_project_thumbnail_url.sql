-- ============================================================================
-- Migration: Add optional thumbnail_url column to public.projects
-- Enables compact square project cover images on Project Lanes, chips & forms.
-- ============================================================================

ALTER TABLE public.projects
    ADD COLUMN IF NOT EXISTS thumbnail_url TEXT NULL;
