-- =============================================================================
-- Migration: Phase 5 Commercial SaaS Licensing, Super Admin & Billing Ledger
-- Upgrades existing Multi-Tenant Database with:
--   1. `profiles.is_super_admin` + grant Super Admin to platform owner
--   2. Commercial Licensing columns on `organizations` (`subscription_status`, `expires_at`, `max_members`, `allowed_modules`, `owner_claim_token`, etc.)
--   3. `subscription_invoices` table + RLS policies
--   4. `demo_trial_sessions` table + RLS policies
--   5. Super Admin RLS policies on `organizations` & `organization_members` so Super Admin can manage all 100+ customer tenants
--   6. Updated `get_active_org_id()` & `is_org_member()` to allow Super Admin workspace inspection
-- =============================================================================

BEGIN;

-- 1. Add Super Admin flag to profiles and grant to platform owner
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS is_super_admin BOOLEAN NOT NULL DEFAULT false;

UPDATE public.profiles
SET is_super_admin = true
WHERE LOWER(email) = 'dramaeveryday222@gmail.com';

-- 2. Add Commercial SaaS & Module Licensing columns to organizations
ALTER TABLE public.organizations
ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (subscription_status IN ('TRIAL', 'ACTIVE', 'GRACE_PERIOD', 'EXPIRED', 'SUSPENDED')),
ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ DEFAULT NULL,
ADD COLUMN IF NOT EXISTS grace_period_days INTEGER NOT NULL DEFAULT 7,
ADD COLUMN IF NOT EXISTS max_members INTEGER NOT NULL DEFAULT 100,
ADD COLUMN IF NOT EXISTS allowed_modules JSONB DEFAULT NULL,
ADD COLUMN IF NOT EXISTS owner_claim_token TEXT UNIQUE DEFAULT NULL,
ADD COLUMN IF NOT EXISTS billing_email TEXT DEFAULT NULL,
ADD COLUMN IF NOT EXISTS external_customer_id TEXT DEFAULT NULL;

-- Ensure Primary Default Organization has LIFETIME / UNLIMITED entitlement
UPDATE public.organizations
SET plan_tier = 'LIFETIME',
    subscription_status = 'ACTIVE',
    expires_at = NULL,
    max_members = 999
WHERE id = '00000000-0000-0000-0000-000000000001'::UUID;

-- 3. Upgrade `get_active_org_id()` & `is_org_member()` so Super Admin can inspect any customer workspace
CREATE OR REPLACE FUNCTION public.get_active_org_id()
RETURNS UUID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid UUID;
    v_org_id UUID;
BEGIN
    v_uid := auth.uid();
    IF v_uid IS NULL THEN
        RETURN '00000000-0000-0000-0000-000000000001'::UUID;
    END IF;

    -- 1. Check user's selected current_org_id if they are an ACTIVE member OR a Super Admin
    SELECT p.current_org_id INTO v_org_id
    FROM public.profiles p
    WHERE p.id = v_uid
      AND p.current_org_id IS NOT NULL
      AND (
          COALESCE(p.is_super_admin, false) = true
          OR EXISTS (
              SELECT 1 FROM public.organization_members om
              WHERE om.org_id = p.current_org_id
                AND om.user_id = v_uid
                AND om.status = 'ACTIVE'
          )
      );

    IF v_org_id IS NOT NULL THEN
        RETURN v_org_id;
    END IF;

    -- 2. Fallback to the first ACTIVE organization membership for this user
    SELECT om.org_id INTO v_org_id
    FROM public.organization_members om
    WHERE om.user_id = v_uid AND om.status = 'ACTIVE'
    ORDER BY om.joined_at ASC
    LIMIT 1;

    RETURN COALESCE(v_org_id, '00000000-0000-0000-0000-000000000001'::UUID);
END;
$$;

CREATE OR REPLACE FUNCTION public.is_org_member(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid UUID;
BEGIN
    v_uid := auth.uid();
    IF v_uid IS NULL OR target_org_id IS NULL THEN
        RETURN false;
    END IF;

    IF target_org_id = public.get_active_org_id() THEN
        RETURN true;
    END IF;

    RETURN EXISTS (
        SELECT 1
        FROM public.organization_members om
        WHERE om.org_id = target_org_id
          AND om.user_id = v_uid
          AND om.status = 'ACTIVE'
    ) OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = v_uid
          AND COALESCE(p.is_super_admin, false) = true
    );
END;
$$;

-- 4. Create Subscription Invoices & Payment Webhook Ledger Table
CREATE TABLE IF NOT EXISTS public.subscription_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    invoice_number TEXT NOT NULL UNIQUE,
    plan_tier TEXT NOT NULL DEFAULT 'PRO',
    amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'THB',
    billing_cycle TEXT NOT NULL DEFAULT 'MONTHLY' CHECK (billing_cycle IN ('MONTHLY', 'YEARLY', 'LIFETIME')),
    payment_method TEXT NOT NULL DEFAULT 'BANK_TRANSFER' CHECK (payment_method IN ('STRIPE', 'OMISE', 'BANK_TRANSFER', 'MANUAL')),
    payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (payment_status IN ('PENDING', 'PAID', 'REJECTED', 'FAILED')),
    slip_url TEXT DEFAULT NULL,
    note TEXT DEFAULT NULL,
    external_charge_id TEXT DEFAULT NULL,
    period_start TIMESTAMPTZ DEFAULT now(),
    period_end TIMESTAMPTZ DEFAULT NULL,
    approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscription_invoices_org_id ON public.subscription_invoices(org_id);
CREATE INDEX IF NOT EXISTS idx_subscription_invoices_status ON public.subscription_invoices(payment_status);

ALTER TABLE public.subscription_invoices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS subscription_invoices_select_policy ON public.subscription_invoices;
CREATE POLICY subscription_invoices_select_policy ON public.subscription_invoices
FOR SELECT TO authenticated
USING (
    org_id = public.get_active_org_id()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_super_admin = true)
);

DROP POLICY IF EXISTS subscription_invoices_insert_policy ON public.subscription_invoices;
CREATE POLICY subscription_invoices_insert_policy ON public.subscription_invoices
FOR INSERT TO authenticated
WITH CHECK (
    org_id = public.get_active_org_id()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_super_admin = true)
);

DROP POLICY IF EXISTS subscription_invoices_update_policy ON public.subscription_invoices;
CREATE POLICY subscription_invoices_update_policy ON public.subscription_invoices
FOR UPDATE TO authenticated
USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_super_admin = true)
);

-- 5. Allow Super Admin to view/insert/update any organization or organization_members record
DROP POLICY IF EXISTS org_select_policy ON public.organizations;
CREATE POLICY org_select_policy ON public.organizations
FOR SELECT TO authenticated
USING (true);

DROP POLICY IF EXISTS org_insert_policy ON public.organizations;
CREATE POLICY org_insert_policy ON public.organizations
FOR INSERT TO authenticated
WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_super_admin = true)
    OR owner_id = auth.uid()
);

DROP POLICY IF EXISTS org_update_policy ON public.organizations;
CREATE POLICY org_update_policy ON public.organizations
FOR UPDATE TO authenticated
USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_super_admin = true)
    OR owner_claim_token IS NOT NULL
    OR EXISTS (
        SELECT 1 FROM public.organization_members om
        WHERE om.org_id = id
          AND om.user_id = auth.uid()
          AND om.role IN ('OWNER', 'ADMIN')
          AND om.status = 'ACTIVE'
    )
);

-- 6. Database Trigger to Enforce max_members Quota on ACTIVE Organization Members
CREATE OR REPLACE FUNCTION public.check_organization_member_quota()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_max_members INTEGER;
    v_active_count INTEGER;
BEGIN
    IF NEW.status = 'ACTIVE' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'ACTIVE') THEN
        SELECT COALESCE(max_members, 100) INTO v_max_members
        FROM public.organizations
        WHERE id = NEW.org_id;

        SELECT COUNT(*) INTO v_active_count
        FROM public.organization_members
        WHERE org_id = NEW.org_id
          AND status = 'ACTIVE'
          AND id IS DISTINCT FROM NEW.id;

        IF v_active_count >= v_max_members THEN
            RAISE EXCEPTION 'Organization member quota exceeded (% / % active members). Please upgrade your plan.', v_active_count, v_max_members;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_org_member_quota ON public.organization_members;
CREATE TRIGGER trg_enforce_org_member_quota
BEFORE INSERT OR UPDATE ON public.organization_members
FOR EACH ROW
EXECUTE FUNCTION public.check_organization_member_quota();

-- 7. Auto-Unlock Profile (is_approved = true & current_org_id) when Organization Member becomes ACTIVE
CREATE OR REPLACE FUNCTION public.sync_profile_approval_on_org_member_active()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.status = 'ACTIVE' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'ACTIVE') THEN
        UPDATE public.profiles
        SET is_approved = true,
            current_org_id = COALESCE(current_org_id, NEW.org_id),
            role = CASE WHEN NEW.role IN ('OWNER', 'ADMIN') THEN 'ADMIN' ELSE role END
        WHERE id = NEW.user_id;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_profile_approval_on_org_member ON public.organization_members;
CREATE TRIGGER trg_sync_profile_approval_on_org_member
AFTER INSERT OR UPDATE ON public.organization_members
FOR EACH ROW
EXECUTE FUNCTION public.sync_profile_approval_on_org_member_active();

-- 8. Create 10-Minute Demo Sandbox Quota & Trial Tracking Table (demo_trial_sessions)
CREATE TABLE IF NOT EXISTS public.demo_trial_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE,
    email TEXT NOT NULL,
    full_name TEXT DEFAULT 'ผู้ทดลองเล่น',
    auth_provider TEXT DEFAULT 'email',
    elapsed_seconds INTEGER NOT NULL DEFAULT 0,
    quota_seconds INTEGER NOT NULL DEFAULT 600,
    session_count INTEGER NOT NULL DEFAULT 1,
    is_blocked BOOLEAN NOT NULL DEFAULT false,
    last_active_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_demo_trial_sessions_email_lower
ON public.demo_trial_sessions (LOWER(email));

ALTER TABLE public.demo_trial_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS demo_trial_sessions_select_policy ON public.demo_trial_sessions;
CREATE POLICY demo_trial_sessions_select_policy ON public.demo_trial_sessions
FOR SELECT TO authenticated
USING (
    user_id = auth.uid()
    OR LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_super_admin = true)
);

DROP POLICY IF EXISTS demo_trial_sessions_insert_policy ON public.demo_trial_sessions;
CREATE POLICY demo_trial_sessions_insert_policy ON public.demo_trial_sessions
FOR INSERT TO authenticated
WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_super_admin = true)
);

DROP POLICY IF EXISTS demo_trial_sessions_update_policy ON public.demo_trial_sessions;
CREATE POLICY demo_trial_sessions_update_policy ON public.demo_trial_sessions
FOR UPDATE TO authenticated
USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_super_admin = true)
);

COMMIT;

NOTIFY pgrst, 'reload schema';
