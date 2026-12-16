-- Commercial Readiness, Shared Workspace Multi-Tenancy, Email Safety & Payment Webhook Hardening
-- Strictly additive: preserves existing pilot containment triggers, founder_admins,
-- complimentary_grants, and Annie's complimentary Scale subscription.

-- ── 1. Workspace Membership Helpers ───────────────────────────────
CREATE SCHEMA IF NOT EXISTS vanessa_private;
REVOKE ALL ON SCHEMA vanessa_private FROM PUBLIC;
GRANT USAGE ON SCHEMA vanessa_private TO authenticated;

CREATE OR REPLACE FUNCTION vanessa_private.is_workspace_member(p_workspace_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_workspace_id IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM public.workspaces w
      WHERE w.id = p_workspace_id AND w.owner_user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.workspace_members m
      WHERE m.workspace_id = p_workspace_id
        AND m.user_id = auth.uid()
        AND m.status = 'active'
    )
  );
$$;

REVOKE ALL ON FUNCTION vanessa_private.is_workspace_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION vanessa_private.is_workspace_member(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION vanessa_private.resolve_user_workspace_id(p_user_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (SELECT id FROM public.workspaces WHERE owner_user_id = p_user_id LIMIT 1),
    (SELECT workspace_id FROM public.workspace_members WHERE user_id = p_user_id AND status = 'active' ORDER BY created_at ASC LIMIT 1)
  );
$$;

REVOKE ALL ON FUNCTION vanessa_private.resolve_user_workspace_id(uuid) FROM PUBLIC, anon, authenticated;

-- ── 2. Workspace Scoping Across All Core CRM Tables ───────────────
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.deal_items ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.deal_autopsies ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.pipeline_stages ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.action_items ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.interactions ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.promises ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.emails ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.email_templates ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.coaching_goals ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.fact_change_log ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.daily_briefs ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.coaching_summaries ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;
ALTER TABLE public.lead_imports ADD COLUMN IF NOT EXISTS workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_companies_workspace ON public.companies(workspace_id) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_contacts_workspace ON public.contacts(workspace_id) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_deals_workspace ON public.deals(workspace_id) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_action_items_workspace ON public.action_items(workspace_id, status);
CREATE INDEX IF NOT EXISTS idx_interactions_workspace ON public.interactions(workspace_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_promises_workspace ON public.promises(workspace_id, status);
CREATE INDEX IF NOT EXISTS idx_emails_workspace ON public.emails(workspace_id, status);
CREATE INDEX IF NOT EXISTS idx_email_templates_workspace ON public.email_templates(workspace_id, is_active);
CREATE INDEX IF NOT EXISTS idx_meetings_workspace ON public.meetings(workspace_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_catalog_items_workspace ON public.catalog_items(workspace_id, is_active);
CREATE INDEX IF NOT EXISTS idx_sales_pipelines_workspace ON public.sales_pipelines(workspace_id, is_active);
CREATE INDEX IF NOT EXISTS idx_sales_playbooks_workspace ON public.sales_playbooks(workspace_id, is_active);

-- Backfill workspace_id for existing rows safely and idempotently
UPDATE public.companies t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.contacts t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.deals t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.deal_items t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.deal_autopsies t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.sales_pipelines t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.pipeline_stages t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.catalog_items t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.meetings t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.sales_playbooks t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.action_items t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.interactions t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.promises t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.emails t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.email_templates t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.coaching_goals t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.fact_change_log t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.daily_briefs t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.coaching_summaries t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;
UPDATE public.lead_imports t SET workspace_id = w.id FROM public.workspaces w WHERE t.workspace_id IS NULL AND w.owner_user_id = t.user_id;

-- Auto-populate workspace_id on INSERT when omitted by caller
CREATE OR REPLACE FUNCTION vanessa_private.populate_workspace_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.workspace_id IS NULL AND NEW.user_id IS NOT NULL THEN
    NEW.workspace_id := vanessa_private.resolve_user_workspace_id(NEW.user_id);
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION vanessa_private.populate_workspace_id() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'companies', 'contacts', 'deals', 'deal_items', 'deal_autopsies',
    'sales_pipelines', 'pipeline_stages', 'catalog_items', 'meetings', 'sales_playbooks',
    'action_items', 'interactions', 'promises', 'emails', 'email_templates',
    'coaching_goals', 'fact_change_log', 'daily_briefs', 'coaching_summaries', 'lead_imports'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_populate_workspace_id ON public.%I', tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_populate_workspace_id BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION vanessa_private.populate_workspace_id()',
      tbl
    );
  END LOOP;
END;
$$;

-- Upgrade RLS policies for shared multi-member workspace collaboration while preserving strict tenant isolation
DO $$
DECLARE
  tbl text;
  pol record;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'companies', 'contacts', 'catalog_items', 'sales_pipelines', 'pipeline_stages',
    'deals', 'deal_items', 'deal_autopsies', 'meetings', 'sales_playbooks',
    'action_items', 'interactions', 'promises', 'emails', 'email_templates',
    'coaching_goals', 'fact_change_log', 'daily_briefs', 'coaching_summaries', 'lead_imports',
    'business_profiles'
  ] LOOP
    -- Preserve restrictive policies (e.g., pilot_email_draft_*) and replace only permissive workspace policies cleanly
    FOR pol IN
      SELECT policyname FROM pg_policies
      WHERE schemaname = 'public' AND tablename = tbl AND permissive = 'PERMISSIVE'
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;

    EXECUTE format(
      'CREATE POLICY "Workspace members access %1$s" ON public.%1$I FOR ALL TO authenticated USING (auth.uid() = user_id OR (workspace_id IS NOT NULL AND vanessa_private.is_workspace_member(workspace_id))) WITH CHECK ((auth.uid() = user_id OR (workspace_id IS NOT NULL AND vanessa_private.is_workspace_member(workspace_id))) AND (workspace_id IS NULL OR vanessa_private.is_workspace_member(workspace_id)))',
      tbl
    );
  END LOOP;
END;
$$;

-- Update limit enforcement triggers to enforce limits across shared workspace_id (falling back to owner_user_id)
CREATE OR REPLACE FUNCTION enforce_company_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ws_id uuid;
  v_limit integer;
  v_count integer;
BEGIN
  IF NEW.is_active IS NOT TRUE THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.is_active IS TRUE THEN
    RETURN NEW;
  END IF;

  v_ws_id := COALESCE(NEW.workspace_id, vanessa_private.resolve_user_workspace_id(NEW.user_id));

  SELECT COALESCE(ws.custom_max_companies, sp.max_companies)
  INTO v_limit
  FROM workspace_subscriptions ws
  JOIN subscription_plans sp ON sp.id = ws.plan_id
  WHERE ws.workspace_id = v_ws_id
  LIMIT 1;

  IF NOT FOUND THEN
    v_limit := 50;
  END IF;

  IF v_limit IS NOT NULL THEN
    SELECT count(*) INTO v_count
    FROM companies
    WHERE is_active = true
      AND ((v_ws_id IS NOT NULL AND workspace_id = v_ws_id) OR (v_ws_id IS NULL AND user_id = NEW.user_id));

    IF v_count >= v_limit THEN
      RAISE EXCEPTION 'PLAN_LIMIT_EXCEEDED:company_limit:%', v_limit
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION enforce_contact_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ws_id uuid;
  v_limit integer;
  v_count integer;
BEGIN
  IF NEW.is_active IS NOT TRUE THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.is_active IS TRUE THEN
    RETURN NEW;
  END IF;

  v_ws_id := COALESCE(NEW.workspace_id, vanessa_private.resolve_user_workspace_id(NEW.user_id));

  SELECT COALESCE(ws.custom_max_contacts, sp.max_contacts)
  INTO v_limit
  FROM workspace_subscriptions ws
  JOIN subscription_plans sp ON sp.id = ws.plan_id
  WHERE ws.workspace_id = v_ws_id
  LIMIT 1;

  IF NOT FOUND THEN
    v_limit := 100;
  END IF;

  IF v_limit IS NOT NULL THEN
    SELECT count(*) INTO v_count
    FROM contacts
    WHERE is_active = true
      AND ((v_ws_id IS NOT NULL AND workspace_id = v_ws_id) OR (v_ws_id IS NULL AND user_id = NEW.user_id));

    IF v_count >= v_limit THEN
      RAISE EXCEPTION 'PLAN_LIMIT_EXCEEDED:contact_limit:%', v_limit
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION enforce_pipeline_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ws_id uuid;
  v_multi_allowed boolean := false;
  v_count integer;
BEGIN
  v_ws_id := COALESCE(NEW.workspace_id, vanessa_private.resolve_user_workspace_id(NEW.user_id));
  PERFORM pg_advisory_xact_lock(hashtextextended(COALESCE(v_ws_id, NEW.user_id)::text, 1426));
  IF NEW.is_active IS NOT TRUE THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.is_active IS TRUE THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE((ws.feature_overrides->>'multi_pipeline')::boolean, (sp.features->>'multi_pipeline')::boolean, ws.plan_id != 'free')
  INTO v_multi_allowed
  FROM workspace_subscriptions ws
  JOIN subscription_plans sp ON sp.id = ws.plan_id
  WHERE ws.workspace_id = v_ws_id
  LIMIT 1;

  IF NOT FOUND THEN
    v_multi_allowed := false;
  END IF;

  IF v_multi_allowed IS NOT TRUE THEN
    SELECT count(*) INTO v_count
    FROM sales_pipelines
    WHERE is_active = true
      AND ((v_ws_id IS NOT NULL AND workspace_id = v_ws_id) OR (v_ws_id IS NULL AND user_id = NEW.user_id));

    IF v_count >= 1 THEN
      RAISE EXCEPTION 'PLAN_LIMIT_EXCEEDED:pipeline_limit:1'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ── 3. Workspace Invites (Token Acceptance Flow) ──────────────────
CREATE TABLE IF NOT EXISTS public.workspace_invites (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  member_id    uuid NOT NULL REFERENCES public.workspace_members(id) ON DELETE CASCADE,
  email        text NOT NULL,
  role         text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  token_hash   text NOT NULL UNIQUE,
  invited_by   uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at   timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  accepted_at  timestamptz NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_workspace_invites_ws ON public.workspace_invites(workspace_id, email);
CREATE INDEX IF NOT EXISTS idx_workspace_invites_token ON public.workspace_invites(token_hash) WHERE accepted_at IS NULL;

ALTER TABLE public.workspace_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_invites FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Workspace owners manage workspace_invites" ON public.workspace_invites;
CREATE POLICY "Workspace owners manage workspace_invites"
  ON public.workspace_invites FOR ALL
  TO authenticated
  USING (vanessa_private.owns_workspace(workspace_id))
  WITH CHECK (vanessa_private.owns_workspace(workspace_id));

REVOKE ALL ON public.workspace_invites FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_invites TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.accept_workspace_invite(p_token_hash text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_invite public.workspace_invites%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT lower(email) INTO v_email FROM auth.users WHERE id = v_uid;
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'User email unavailable' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_invite
  FROM public.workspace_invites
  WHERE token_hash = p_token_hash
    AND accepted_at IS NULL
    AND expires_at > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation is invalid or has expired' USING ERRCODE = 'P0001';
  END IF;

  IF lower(v_invite.email) <> v_email THEN
    RAISE EXCEPTION 'Sign in with the invited email address (%) to accept this invite', v_invite.email
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.workspace_members
  SET user_id = v_uid,
      status = 'active',
      updated_at = now()
  WHERE id = v_invite.member_id
    AND workspace_id = v_invite.workspace_id
    AND status != 'revoked';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation seat was revoked' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.workspace_invites
  SET accepted_at = now()
  WHERE id = v_invite.id;

  INSERT INTO public.workspace_audit_logs (workspace_id, actor_user_id, event_type, summary, metadata)
  VALUES (
    v_invite.workspace_id,
    v_uid,
    'team.invite_accepted',
    v_email || ' accepted workspace invitation',
    jsonb_build_object('email', v_email, 'role', v_invite.role)
  );

  RETURN v_invite.workspace_id;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_workspace_invite(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_workspace_invite(text) TO authenticated, service_role;

-- ── 4. Email Deliverability, Unsubscribe & Webhook Deduplication ───
CREATE TABLE IF NOT EXISTS public.email_suppressions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email           text NOT NULL,
  reason          text NOT NULL CHECK (reason IN ('unsubscribed', 'bounced', 'complained', 'manual')),
  source_email_id uuid NULL REFERENCES public.emails(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_email_suppressions_ws_email
  ON public.email_suppressions(COALESCE(workspace_id, user_id), lower(email));
CREATE INDEX IF NOT EXISTS idx_email_suppressions_user ON public.email_suppressions(user_id);

ALTER TABLE public.email_suppressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_suppressions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Workspace members access email_suppressions" ON public.email_suppressions;
CREATE POLICY "Workspace members access email_suppressions"
  ON public.email_suppressions FOR ALL
  TO authenticated
  USING (auth.uid() = user_id OR (workspace_id IS NOT NULL AND vanessa_private.is_workspace_member(workspace_id)))
  WITH CHECK (auth.uid() = user_id OR (workspace_id IS NOT NULL AND vanessa_private.is_workspace_member(workspace_id)));

DROP TRIGGER IF EXISTS trg_populate_workspace_id ON public.email_suppressions;
CREATE TRIGGER trg_populate_workspace_id
  BEFORE INSERT ON public.email_suppressions
  FOR EACH ROW EXECUTE FUNCTION vanessa_private.populate_workspace_id();

REVOKE ALL ON public.email_suppressions FROM anon;
GRANT SELECT, INSERT, DELETE ON public.email_suppressions TO authenticated, service_role;

ALTER TABLE public.emails ADD COLUMN IF NOT EXISTS unsubscribe_token text NULL;
ALTER TABLE public.email_events ADD COLUMN IF NOT EXISTS svix_id text NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_events_svix_id
  ON public.email_events(svix_id)
  WHERE svix_id IS NOT NULL;

-- ── 5. Payment Webhook Event Idempotency (Razorpay Ready, Disabled Until Approved) ──
CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider     text NOT NULL,
  event_id     text NOT NULL,
  event_type   text NOT NULL,
  workspace_id uuid NULL REFERENCES public.workspaces(id) ON DELETE SET NULL,
  payload      jsonb NOT NULL DEFAULT '{}'::jsonb,
  processed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, event_id)
);

ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_webhook_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_webhook_events TO service_role;

-- ── 6. Accurate Aggregation RPCs (No Silent Row Caps) ────────────
CREATE OR REPLACE FUNCTION public.get_workspace_currency_summary(p_user_id uuid)
RETURNS TABLE (
  status text,
  currency text,
  deal_count bigint,
  total_amount numeric,
  weighted_amount numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ws_id uuid;
BEGIN
  IF auth.role() <> 'service_role' AND auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  v_ws_id := vanessa_private.resolve_user_workspace_id(p_user_id);

  RETURN QUERY
  SELECT
    d.status,
    upper(d.currency) AS currency,
    count(*)::bigint AS deal_count,
    COALESCE(sum(d.amount), 0)::numeric AS total_amount,
    COALESCE(sum(d.amount * (d.probability::numeric / 100.0)), 0)::numeric AS weighted_amount
  FROM public.deals d
  WHERE d.is_active = true
    AND (
      (v_ws_id IS NOT NULL AND d.workspace_id = v_ws_id)
      OR d.user_id = p_user_id
    )
  GROUP BY d.status, upper(d.currency);
END;
$$;

REVOKE ALL ON FUNCTION public.get_workspace_currency_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_workspace_currency_summary(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_admin_workspace_usage_counts()
RETURNS TABLE (
  workspace_id uuid,
  companies_count bigint,
  contacts_count bigint,
  seats_used bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    w.id AS workspace_id,
    (
      SELECT count(*)::bigint FROM public.companies c
      WHERE c.is_active = true AND (c.workspace_id = w.id OR (c.workspace_id IS NULL AND c.user_id = w.owner_user_id))
    ) AS companies_count,
    (
      SELECT count(*)::bigint FROM public.contacts ct
      WHERE ct.is_active = true AND (ct.workspace_id = w.id OR (ct.workspace_id IS NULL AND ct.user_id = w.owner_user_id))
    ) AS contacts_count,
    GREATEST(1, (
      SELECT count(*)::bigint FROM public.workspace_members m
      WHERE m.workspace_id = w.id AND m.status IN ('active', 'invited')
    )) AS seats_used
  FROM public.workspaces w;
$$;

REVOKE ALL ON FUNCTION public.get_admin_workspace_usage_counts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_workspace_usage_counts() TO service_role;
