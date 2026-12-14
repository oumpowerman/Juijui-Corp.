-- =====================================================================================
-- Shoot Checklist 3-Round Trip History & Reports Setup (Enterprise Multi-Tenant RLS)
-- ตารางเก็บประวัติการออกกองแยกเฉพาะ รองรับข้อมูลหลักหมื่นรายการ + Server-side Pagination
-- =====================================================================================

CREATE TABLE IF NOT EXISTS public.shoot_trip_logs (
    id TEXT PRIMARY KEY,
    org_id UUID NOT NULL DEFAULT public.get_active_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    preset_id TEXT,
    preset_name TEXT,
    status TEXT NOT NULL DEFAULT 'IN_PROGRESS' CHECK (status IN ('IN_PROGRESS', 'COMPLETED')),
    current_round TEXT NOT NULL DEFAULT 'PACK_OUT',
    rounds JSONB NOT NULL DEFAULT '{}'::jsonb,
    search_text TEXT NOT NULL DEFAULT '',
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes สำหรับการแบ่งหน้า (Pagination) และการกรองระดับ SQL
CREATE INDEX IF NOT EXISTS idx_shoot_trip_logs_org_id
    ON public.shoot_trip_logs(org_id);

CREATE INDEX IF NOT EXISTS idx_shoot_trip_logs_org_updated
    ON public.shoot_trip_logs(org_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_shoot_trip_logs_org_status
    ON public.shoot_trip_logs(org_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_shoot_trip_logs_org_created
    ON public.shoot_trip_logs(org_id, created_at DESC);

-- เปิดใช้งาน Row-Level Security (RLS) แยกข้อมูลตามองค์กร (Multi-Tenant Isolation)
ALTER TABLE public.shoot_trip_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_select_shoot_trip_logs" ON public.shoot_trip_logs;
CREATE POLICY "tenant_isolation_select_shoot_trip_logs" ON public.shoot_trip_logs
    FOR SELECT TO authenticated
    USING (public.is_org_member(org_id));

DROP POLICY IF EXISTS "tenant_isolation_modify_shoot_trip_logs" ON public.shoot_trip_logs;
CREATE POLICY "tenant_isolation_modify_shoot_trip_logs" ON public.shoot_trip_logs
    FOR ALL TO authenticated
    USING (org_id = public.get_active_org_id())
    WITH CHECK (org_id = public.get_active_org_id());

-- =====================================================================================
-- Auto-Migration: ย้ายข้อมูลประวัติเดิมจาก master_options (SHOOT_TRIP_ARCHIVE) เข้าตารางใหม่
-- =====================================================================================
DO $$
DECLARE
    rec RECORD;
    parsed JSONB;
BEGIN
    FOR rec IN
        SELECT id, org_id, key, label, parent_key, description
        FROM public.master_options
        WHERE type = 'SHOOT_TRIP_ARCHIVE' AND is_active = true AND description IS NOT NULL
    LOOP
        BEGIN
            parsed := rec.description::jsonb;
            INSERT INTO public.shoot_trip_logs (
                id,
                org_id,
                title,
                preset_id,
                preset_name,
                status,
                current_round,
                rounds,
                search_text,
                created_at,
                updated_at
            )
            VALUES (
                COALESCE(parsed->>'id', rec.key),
                rec.org_id,
                COALESCE(parsed->>'title', rec.label, 'ออกกองทั่วไป'),
                COALESCE(parsed->>'presetId', rec.parent_key),
                parsed->>'presetName',
                CASE
                    WHEN (parsed->'rounds' ? 'PACK_OUT')
                     AND (parsed->'rounds' ? 'PACK_BACK')
                     AND (parsed->'rounds' ? 'RETURN_STORAGE')
                    THEN 'COMPLETED'
                    ELSE COALESCE(parsed->>'status', 'IN_PROGRESS')
                END,
                COALESCE(parsed->>'currentRound', 'PACK_OUT'),
                COALESCE(parsed->'rounds', '{}'::jsonb),
                lower(COALESCE(parsed->>'title', '') || ' ' || COALESCE(parsed->>'presetName', '')),
                COALESCE((parsed->>'createdAt')::timestamptz, now()),
                COALESCE((parsed->>'updatedAt')::timestamptz, now())
            )
            ON CONFLICT (id) DO NOTHING;
        EXCEPTION WHEN OTHERS THEN
            -- ข้ามรายการที่ JSON ไม่สมบูรณ์โดยไม่ทำให้ Migration ล้มเหลว
            CONTINUE;
        END;
    END LOOP;
END $$;
