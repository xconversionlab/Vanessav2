-- Module 13 — Migration 00025
-- Freemium SaaS Business Model:
--   * 4 configurable subscription tiers (Free, Studio, Team, Scale)
--   * Workspaces, members (seat limits), and subscriptions
--   * Database-enforced company, contact, and seat limits via triggers
--   * Atomic AI usage accounting & automatic monthly quota resets
--   * Automatic Free-plan provisioning for new auth.users signups
--   * Super Admin founder controls & audit trails
--   * Auth/abuse rate limiting backing store

-- ── 1. Subscription Plans Catalog ─────────────────────────────────
CREATE TABLE subscription_plans (
  id                  text PRIMARY KEY CHECK (id IN ('free', 'studio', 'team', 'scale')),
  name                text NOT NULL,
  tagline             text NOT NULL DEFAULT '',
  price_monthly_cents integer NOT NULL DEFAULT 0 CHECK (price_monthly_cents >= 0),
  seat_limit          integer NOT NULL DEFAULT 1 CHECK (seat_limit >= 1),
  max_companies       integer NULL CHECK (max_companies IS NULL OR max_companies >= 0),
  max_contacts        integer NULL CHECK (max_contacts IS NULL OR max_contacts >= 0),
  monthly_ai_actions  integer NOT NULL DEFAULT 15 CHECK (monthly_ai_actions >= 0),
  features            jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active           boolean NOT NULL DEFAULT true,
  sort_order          integer NOT NULL DEFAULT 0,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_subscription_plans_updated_at
  BEFORE UPDATE ON subscription_plans
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

INSERT INTO subscription_plans (
  id, name, tagline, price_monthly_cents, seat_limit, max_companies, max_contacts, monthly_ai_actions, features, is_active, sort_order
) VALUES
  (
    'free',
    'Free',
    'Essential CRM for solo sellers getting started — no card required.',
    0,
    1,
    50,
    100,
    15,
    '{
      "ai_daily_brief": false,
      "ai_lead_research": false,
      "ai_email_assist": false,
      "coaching_intelligence": false,
      "relationship_memory": false,
      "bulk_csv_import": false,
      "deal_rescue_signals": false,
      "email_automation": false,
      "team_collaboration": false,
      "advanced_analytics": false,
      "admin_controls": false
    }'::jsonb,
    true,
    1
  ),
  (
    'studio',
    'Studio',
    'Full AI sales intelligence, coaching and relationship memory for solo pros.',
    4900,
    3,
    500,
    2000,
    300,
    '{
      "ai_daily_brief": true,
      "ai_lead_research": true,
      "ai_email_assist": true,
      "coaching_intelligence": true,
      "relationship_memory": true,
      "bulk_csv_import": true,
      "deal_rescue_signals": true,
      "email_automation": false,
      "team_collaboration": false,
      "advanced_analytics": false,
      "admin_controls": false
    }'::jsonb,
    true,
    2
  ),
  (
    'team',
    'Team',
    'Shared team collaboration, email automation and deeper sales analytics.',
    14900,
    8,
    2500,
    10000,
    2000,
    '{
      "ai_daily_brief": true,
      "ai_lead_research": true,
      "ai_email_assist": true,
      "coaching_intelligence": true,
      "relationship_memory": true,
      "bulk_csv_import": true,
      "deal_rescue_signals": true,
      "email_automation": true,
      "team_collaboration": true,
      "advanced_analytics": true,
      "admin_controls": false
    }'::jsonb,
    true,
    3
  ),
  (
    'scale',
    'Scale',
    'High-volume AI capacity, unlimited CRM records and organization governance.',
    39900,
    30,
    NULL,
    NULL,
    10000,
    '{
      "ai_daily_brief": true,
      "ai_lead_research": true,
      "ai_email_assist": true,
      "coaching_intelligence": true,
      "relationship_memory": true,
      "bulk_csv_import": true,
      "deal_rescue_signals": true,
      "email_automation": true,
      "team_collaboration": true,
      "advanced_analytics": true,
      "admin_controls": true
    }'::jsonb,
    true,
    4
  )
ON CONFLICT (id) DO NOTHING;

ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_plans FORCE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read subscription plans"
  ON subscription_plans FOR SELECT
  TO authenticated
  USING (true);

-- ── 2. Workspaces & Members ───────────────────────────────────────
CREATE TABLE workspaces (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id        uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  name                 text NOT NULL DEFAULT 'My Workspace',
  onboarding_completed boolean NOT NULL DEFAULT false,
  onboarding_role      text NULL,
  onboarding_team_size text NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_workspaces_owner ON workspaces(owner_user_id);

CREATE TRIGGER trg_workspaces_updated_at
  BEFORE UPDATE ON workspaces
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TABLE workspace_members (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id       uuid NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invited_email text NOT NULL,
  role          text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'revoked')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_workspace_members_unique_active_email
  ON workspace_members(workspace_id, lower(invited_email))
  WHERE status != 'revoked';

CREATE INDEX idx_workspace_members_user ON workspace_members(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX idx_workspace_members_workspace ON workspace_members(workspace_id);

CREATE TRIGGER trg_workspace_members_updated_at
  BEFORE UPDATE ON workspace_members
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspaces FORCE ROW LEVEL SECURITY;

CREATE POLICY "Owners and members can view their workspace"
  ON workspaces FOR SELECT
  TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR id IN (SELECT workspace_id FROM workspace_members WHERE user_id = auth.uid() AND status = 'active')
  );

CREATE POLICY "Owners can update their workspace"
  ON workspaces FOR UPDATE
  TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (owner_user_id = auth.uid());

ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_members FORCE ROW LEVEL SECURITY;

CREATE SCHEMA IF NOT EXISTS vanessa_private;
REVOKE ALL ON SCHEMA vanessa_private FROM PUBLIC;
GRANT USAGE ON SCHEMA vanessa_private TO authenticated;
CREATE FUNCTION vanessa_private.owns_workspace(p_workspace_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$ SELECT EXISTS(SELECT 1 FROM public.workspaces WHERE id = p_workspace_id AND owner_user_id = auth.uid()) $$;
REVOKE ALL ON FUNCTION vanessa_private.owns_workspace(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION vanessa_private.owns_workspace(uuid) TO authenticated;

CREATE POLICY "Workspace owners and members can view team roster"
  ON workspace_members FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR vanessa_private.owns_workspace(workspace_id)
  );

CREATE POLICY "Workspace owners can manage non-owner seats"
  ON workspace_members FOR INSERT
  TO authenticated
  WITH CHECK (
    vanessa_private.owns_workspace(workspace_id)
    AND role != 'owner'
  );

CREATE POLICY "Workspace owners can update non-owner seats"
  ON workspace_members FOR UPDATE
  TO authenticated
  USING (
    vanessa_private.owns_workspace(workspace_id)
    AND role != 'owner'
  )
  WITH CHECK (
    vanessa_private.owns_workspace(workspace_id)
    AND role != 'owner'
  );

-- ── 3. Workspace Subscriptions & AI Usage Accounting ──────────────
CREATE TABLE workspace_subscriptions (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id             uuid NOT NULL UNIQUE REFERENCES workspaces(id) ON DELETE CASCADE,
  plan_id                  text NOT NULL DEFAULT 'free' REFERENCES subscription_plans(id),
  status                   text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'trialing', 'past_due', 'canceled', 'comped')),
  is_complimentary         boolean NOT NULL DEFAULT false,
  complimentary_reason     text NULL,
  custom_seat_limit        integer NULL CHECK (custom_seat_limit IS NULL OR custom_seat_limit >= 1),
  custom_max_companies     integer NULL CHECK (custom_max_companies IS NULL OR custom_max_companies >= 0),
  custom_max_contacts      integer NULL CHECK (custom_max_contacts IS NULL OR custom_max_contacts >= 0),
  custom_monthly_ai_actions integer NULL CHECK (custom_monthly_ai_actions IS NULL OR custom_monthly_ai_actions >= 0),
  feature_overrides        jsonb NOT NULL DEFAULT '{}'::jsonb,
  payment_gateway_status   text NOT NULL DEFAULT 'unconfigured' CHECK (payment_gateway_status IN ('unconfigured', 'pending_gateway', 'active')),
  current_period_start     timestamptz NOT NULL DEFAULT date_trunc('month', now()),
  current_period_end       timestamptz NOT NULL DEFAULT (date_trunc('month', now()) + interval '1 month'),
  ai_actions_used          integer NOT NULL DEFAULT 0 CHECK (ai_actions_used >= 0),
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_workspace_subscriptions_plan ON workspace_subscriptions(plan_id);
CREATE INDEX idx_workspace_subscriptions_period_end ON workspace_subscriptions(current_period_end);

CREATE TRIGGER trg_workspace_subscriptions_updated_at
  BEFORE UPDATE ON workspace_subscriptions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE workspace_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_subscriptions FORCE ROW LEVEL SECURITY;

-- Read-only for workspace users; mutations happen strictly via SECURITY DEFINER RPCs or Super Admin service_role.
CREATE POLICY "Workspace owners and members can view subscription"
  ON workspace_subscriptions FOR SELECT
  TO authenticated
  USING (
    workspace_id IN (
      SELECT id FROM workspaces WHERE owner_user_id = auth.uid()
      UNION
      SELECT workspace_id FROM workspace_members WHERE user_id = auth.uid() AND status = 'active'
    )
  );

CREATE TABLE ai_usage_periods (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  period_start timestamptz NOT NULL,
  period_end   timestamptz NOT NULL,
  plan_id      text NOT NULL,
  allowance    integer NOT NULL,
  actions_used integer NOT NULL DEFAULT 0 CHECK (actions_used >= 0),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, period_start)
);

CREATE INDEX idx_ai_usage_periods_ws ON ai_usage_periods(workspace_id, period_start DESC);

CREATE TRIGGER trg_ai_usage_periods_updated_at
  BEFORE UPDATE ON ai_usage_periods
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE ai_usage_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_usage_periods FORCE ROW LEVEL SECURITY;

CREATE POLICY "Workspace owners and members can view usage history"
  ON ai_usage_periods FOR SELECT
  TO authenticated
  USING (
    workspace_id IN (
      SELECT id FROM workspaces WHERE owner_user_id = auth.uid()
      UNION
      SELECT workspace_id FROM workspace_members WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- ── 4. Founder Super Admins, Audit Logs & Rate Limits ─────────────
CREATE TABLE founder_admins (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  email      text NOT NULL UNIQUE,
  granted_by text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE founder_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE founder_admins FORCE ROW LEVEL SECURITY;

CREATE TABLE admin_audit_logs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NULL,
  actor_email   text NOT NULL,
  action        text NOT NULL,
  target_type   text NOT NULL,
  target_id     text NOT NULL,
  details       jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_admin_audit_logs_created ON admin_audit_logs(created_at DESC);

ALTER TABLE admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_audit_logs FORCE ROW LEVEL SECURITY;

CREATE TABLE workspace_audit_logs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  actor_user_id uuid NULL,
  event_type    text NOT NULL,
  summary       text NOT NULL,
  metadata      jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_workspace_audit_logs_ws ON workspace_audit_logs(workspace_id, created_at DESC);

ALTER TABLE workspace_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_audit_logs FORCE ROW LEVEL SECURITY;

CREATE POLICY "Workspace owners can view workspace audit logs"
  ON workspace_audit_logs FOR SELECT
  TO authenticated
  USING (
    vanessa_private.owns_workspace(workspace_id)
  );

CREATE TABLE auth_rate_limits (
  key               text PRIMARY KEY,
  attempts          integer NOT NULL DEFAULT 1,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  blocked_until     timestamptz NULL
);

ALTER TABLE auth_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_rate_limits FORCE ROW LEVEL SECURITY;

-- ── 5. Automatic Free-Plan Workspace Provisioning ─────────────────
CREATE OR REPLACE FUNCTION provision_user_workspace(
  p_user_id uuid,
  p_email text,
  p_full_name text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_workspace_id uuid;
  v_workspace_name text;
  v_period_start timestamptz := date_trunc('month', now());
  v_period_end timestamptz := date_trunc('month', now()) + interval '1 month';
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'p_user_id is required';
  END IF;

  v_workspace_name := CASE
    WHEN p_full_name IS NOT NULL AND length(trim(p_full_name)) > 0
      THEN trim(p_full_name) || '''s Workspace'
    ELSE 'My Workspace'
  END;

  INSERT INTO workspaces (owner_user_id, name, onboarding_completed)
  VALUES (p_user_id, v_workspace_name, false)
  ON CONFLICT (owner_user_id) DO UPDATE
    SET updated_at = workspaces.updated_at
  RETURNING id INTO v_workspace_id;

  IF p_email IS NOT NULL AND length(trim(p_email)) > 0 AND NOT EXISTS (SELECT 1 FROM workspace_members WHERE workspace_id = v_workspace_id AND user_id = p_user_id AND role = 'owner' AND status = 'active') THEN
    INSERT INTO workspace_members (workspace_id, user_id, invited_email, role, status)
    VALUES (v_workspace_id, p_user_id, lower(trim(p_email)), 'owner', 'active')
    ON CONFLICT (workspace_id, lower(invited_email)) WHERE status != 'revoked'
    DO UPDATE SET user_id = EXCLUDED.user_id, role = 'owner', status = 'active';
  END IF;

  INSERT INTO workspace_subscriptions (
    workspace_id,
    plan_id,
    status,
    is_complimentary,
    payment_gateway_status,
    current_period_start,
    current_period_end,
    ai_actions_used
  )
  VALUES (
    v_workspace_id,
    'free',
    'active',
    false,
    'unconfigured',
    v_period_start,
    v_period_end,
    0
  )
  ON CONFLICT (workspace_id) DO NOTHING;

  INSERT INTO ai_usage_periods (workspace_id, period_start, period_end, plan_id, allowance, actions_used)
  VALUES (v_workspace_id, v_period_start, v_period_end, 'free', 15, 0)
  ON CONFLICT (workspace_id, period_start) DO NOTHING;

  RETURN v_workspace_id;
END;
$$;

CREATE OR REPLACE FUNCTION handle_new_user_freemium()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM provision_user_workspace(
    NEW.id,
    COALESCE(NEW.email, ''),
    NEW.raw_user_meta_data->>'full_name'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auth_users_provision_freemium ON auth.users;
CREATE TRIGGER trg_auth_users_provision_freemium
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user_freemium();

-- Backfill any pre-existing auth.users rows idempotently.
DO $$
DECLARE
  u record;
BEGIN
  FOR u IN SELECT id, email, raw_user_meta_data FROM auth.users LOOP
    PERFORM provision_user_workspace(u.id, COALESCE(u.email, ''), u.raw_user_meta_data->>'full_name');
  END LOOP;
END;
$$;

-- ── 6. Database-Enforced Workspace Resource Limits ────────────────
CREATE OR REPLACE FUNCTION enforce_company_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit integer;
  v_count integer;
BEGIN
  IF NEW.is_active IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.is_active IS TRUE THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(ws.custom_max_companies, sp.max_companies)
  INTO v_limit
  FROM workspaces w
  JOIN workspace_subscriptions ws ON ws.workspace_id = w.id
  JOIN subscription_plans sp ON sp.id = ws.plan_id
  WHERE w.owner_user_id = NEW.user_id
  LIMIT 1;

  -- Default Free cap if subscription row hasn't been created yet.
  IF NOT FOUND THEN
    v_limit := 50;
  END IF;

  IF v_limit IS NOT NULL THEN
    SELECT count(*) INTO v_count
    FROM companies
    WHERE user_id = NEW.user_id AND is_active = true;

    IF v_count >= v_limit THEN
      RAISE EXCEPTION 'PLAN_LIMIT_EXCEEDED:company_limit:%', v_limit
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_company_limit ON companies;
CREATE TRIGGER trg_enforce_company_limit
  BEFORE INSERT OR UPDATE OF is_active ON companies
  FOR EACH ROW EXECUTE FUNCTION enforce_company_limit();

CREATE OR REPLACE FUNCTION enforce_contact_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit integer;
  v_count integer;
BEGIN
  IF NEW.is_active IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.is_active IS TRUE THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(ws.custom_max_contacts, sp.max_contacts)
  INTO v_limit
  FROM workspaces w
  JOIN workspace_subscriptions ws ON ws.workspace_id = w.id
  JOIN subscription_plans sp ON sp.id = ws.plan_id
  WHERE w.owner_user_id = NEW.user_id
  LIMIT 1;

  IF NOT FOUND THEN
    v_limit := 100;
  END IF;

  IF v_limit IS NOT NULL THEN
    SELECT count(*) INTO v_count
    FROM contacts
    WHERE user_id = NEW.user_id AND is_active = true;

    IF v_count >= v_limit THEN
      RAISE EXCEPTION 'PLAN_LIMIT_EXCEEDED:contact_limit:%', v_limit
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_contact_limit ON contacts;
CREATE TRIGGER trg_enforce_contact_limit
  BEFORE INSERT OR UPDATE OF is_active ON contacts
  FOR EACH ROW EXECUTE FUNCTION enforce_contact_limit();

CREATE OR REPLACE FUNCTION enforce_seat_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit integer;
  v_count integer;
BEGIN
  IF NEW.status NOT IN ('active', 'invited') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status IN ('active', 'invited') THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(ws.custom_seat_limit, sp.seat_limit)
  INTO v_limit
  FROM workspace_subscriptions ws
  JOIN subscription_plans sp ON sp.id = ws.plan_id
  WHERE ws.workspace_id = NEW.workspace_id
  LIMIT 1;

  IF NOT FOUND THEN
    v_limit := 1;
  END IF;

  SELECT count(*) INTO v_count
  FROM workspace_members
  WHERE workspace_id = NEW.workspace_id
    AND status IN ('active', 'invited');

  IF v_count >= v_limit THEN
    RAISE EXCEPTION 'PLAN_LIMIT_EXCEEDED:seat_limit:%', v_limit
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_seat_limit ON workspace_members;
CREATE TRIGGER trg_enforce_seat_limit
  BEFORE INSERT OR UPDATE OF status ON workspace_members
  FOR EACH ROW EXECUTE FUNCTION enforce_seat_limit();

-- ── 7. Atomic AI Quota Consumption & Monthly Reset RPCs ───────────
CREATE OR REPLACE FUNCTION consume_ai_action(
  p_user_id uuid,
  p_amount integer DEFAULT 1
)
RETURNS TABLE (
  allowed boolean,
  actions_used integer,
  monthly_allowance integer,
  plan_id text,
  period_start timestamptz,
  period_end timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ws_id uuid;
  v_sub workspace_subscriptions%ROWTYPE;
  v_plan subscription_plans%ROWTYPE;
  v_allowance integer;
  v_now timestamptz := now();
  v_month_start timestamptz := date_trunc('month', now());
  v_month_end timestamptz := date_trunc('month', now()) + interval '1 month';
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() != p_user_id THEN
    RAISE EXCEPTION 'UNAUTHORIZED: cannot consume AI quota for another user';
  END IF;

  IF p_amount < 1 THEN
    p_amount := 1;
  END IF;

  SELECT id INTO v_ws_id FROM workspaces WHERE owner_user_id = p_user_id LIMIT 1;
  IF v_ws_id IS NULL THEN
    v_ws_id := provision_user_workspace(p_user_id, '', NULL);
  END IF;

  SELECT * INTO v_sub
  FROM workspace_subscriptions
  WHERE workspace_id = v_ws_id
  FOR UPDATE;

  SELECT * INTO v_plan
  FROM subscription_plans
  WHERE id = v_sub.plan_id;

  v_allowance := COALESCE(v_sub.custom_monthly_ai_actions, v_plan.monthly_ai_actions);

  -- Automatic monthly quota reset when the billing period rolls over.
  IF v_now >= v_sub.current_period_end THEN
    INSERT INTO ai_usage_periods (workspace_id, period_start, period_end, plan_id, allowance, actions_used)
    VALUES (v_ws_id, v_sub.current_period_start, v_sub.current_period_end, v_sub.plan_id, v_allowance, v_sub.ai_actions_used)
    ON CONFLICT (workspace_id, period_start) DO UPDATE
      SET actions_used = GREATEST(ai_usage_periods.actions_used, EXCLUDED.actions_used),
          allowance = EXCLUDED.allowance,
          plan_id = EXCLUDED.plan_id;

    UPDATE workspace_subscriptions
    SET current_period_start = v_month_start,
        current_period_end = v_month_end,
        ai_actions_used = 0
    WHERE id = v_sub.id
    RETURNING * INTO v_sub;
  END IF;

  IF v_sub.status IN ('past_due', 'canceled') THEN
    RETURN QUERY SELECT false, v_sub.ai_actions_used, v_allowance, v_sub.plan_id, v_sub.current_period_start, v_sub.current_period_end;
    RETURN;
  END IF;

  IF (v_sub.ai_actions_used + p_amount) > v_allowance THEN
    RETURN QUERY SELECT false, v_sub.ai_actions_used, v_allowance, v_sub.plan_id, v_sub.current_period_start, v_sub.current_period_end;
    RETURN;
  END IF;

  UPDATE workspace_subscriptions
  SET ai_actions_used = ai_actions_used + p_amount
  WHERE id = v_sub.id
  RETURNING * INTO v_sub;

  INSERT INTO ai_usage_periods (workspace_id, period_start, period_end, plan_id, allowance, actions_used)
  VALUES (v_ws_id, v_sub.current_period_start, v_sub.current_period_end, v_sub.plan_id, v_allowance, v_sub.ai_actions_used)
  ON CONFLICT (workspace_id, period_start) DO UPDATE
    SET actions_used = EXCLUDED.actions_used,
        allowance = EXCLUDED.allowance,
        plan_id = EXCLUDED.plan_id;

  RETURN QUERY SELECT true, v_sub.ai_actions_used, v_allowance, v_sub.plan_id, v_sub.current_period_start, v_sub.current_period_end;
END;
$$;

CREATE OR REPLACE FUNCTION refund_ai_action(
  p_user_id uuid,
  p_amount integer DEFAULT 1
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ws_id uuid;
  v_sub workspace_subscriptions%ROWTYPE;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() != p_user_id THEN
    RETURN;
  END IF;

  SELECT id INTO v_ws_id FROM workspaces WHERE owner_user_id = p_user_id LIMIT 1;
  IF v_ws_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE workspace_subscriptions
  SET ai_actions_used = GREATEST(0, ai_actions_used - GREATEST(1, p_amount))
  WHERE workspace_id = v_ws_id
  RETURNING * INTO v_sub;

  IF FOUND THEN
    UPDATE ai_usage_periods
    SET actions_used = v_sub.ai_actions_used
    WHERE workspace_id = v_ws_id AND period_start = v_sub.current_period_start;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION reset_monthly_ai_quotas()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reset_count integer := 0;
  v_sub record;
  v_month_start timestamptz := date_trunc('month', now());
  v_month_end timestamptz := date_trunc('month', now()) + interval '1 month';
BEGIN
  FOR v_sub IN
    SELECT ws.*, COALESCE(ws.custom_monthly_ai_actions, sp.monthly_ai_actions) AS effective_allowance
    FROM workspace_subscriptions ws
    JOIN subscription_plans sp ON sp.id = ws.plan_id
    WHERE ws.current_period_end <= now()
    FOR UPDATE OF ws
  LOOP
    INSERT INTO ai_usage_periods (workspace_id, period_start, period_end, plan_id, allowance, actions_used)
    VALUES (v_sub.workspace_id, v_sub.current_period_start, v_sub.current_period_end, v_sub.plan_id, v_sub.effective_allowance, v_sub.ai_actions_used)
    ON CONFLICT (workspace_id, period_start) DO UPDATE
      SET actions_used = GREATEST(ai_usage_periods.actions_used, EXCLUDED.actions_used);

    UPDATE workspace_subscriptions
    SET current_period_start = v_month_start,
        current_period_end = v_month_end,
        ai_actions_used = 0
    WHERE id = v_sub.id;

    v_reset_count := v_reset_count + 1;
  END LOOP;

  RETURN v_reset_count;
END;
$$;

-- ── 8. Auth / Abuse Rate-Limit RPC ────────────────────────────────
CREATE OR REPLACE FUNCTION check_rate_limit(
  p_key text,
  p_max_attempts integer,
  p_window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row auth_rate_limits%ROWTYPE;
  v_now timestamptz := now();
BEGIN
  SELECT * INTO v_row FROM auth_rate_limits WHERE key = p_key FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO auth_rate_limits (key, attempts, window_started_at)
    VALUES (p_key, 1, v_now);
    RETURN true;
  END IF;

  IF v_row.blocked_until IS NOT NULL AND v_row.blocked_until > v_now THEN
    RETURN false;
  END IF;

  IF (v_now - v_row.window_started_at) > make_interval(secs => p_window_seconds) THEN
    UPDATE auth_rate_limits
    SET attempts = 1, window_started_at = v_now, blocked_until = NULL
    WHERE key = p_key;
    RETURN true;
  END IF;

  IF v_row.attempts >= p_max_attempts THEN
    UPDATE auth_rate_limits
    SET attempts = v_row.attempts + 1,
        blocked_until = v_now + make_interval(secs => p_window_seconds)
    WHERE key = p_key;
    RETURN false;
  END IF;

  UPDATE auth_rate_limits SET attempts = v_row.attempts + 1 WHERE key = p_key;
  RETURN true;
END;
$$;

-- ── 9. Grants for newly created tables & RPCs ─────────────────────
REVOKE ALL ON subscription_plans, workspaces, workspace_members, workspace_subscriptions, ai_usage_periods, workspace_audit_logs, founder_admins, admin_audit_logs, auth_rate_limits FROM anon, authenticated;

GRANT SELECT ON subscription_plans TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON subscription_plans TO service_role;
GRANT SELECT, UPDATE ON workspaces TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON workspaces TO service_role;
GRANT SELECT, INSERT, UPDATE ON workspace_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON workspace_members TO service_role;
GRANT SELECT ON workspace_subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON workspace_subscriptions TO service_role;
GRANT SELECT ON ai_usage_periods TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ai_usage_periods TO service_role;
GRANT SELECT ON workspace_audit_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON workspace_audit_logs TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON founder_admins, admin_audit_logs, auth_rate_limits TO service_role;

REVOKE ALL ON FUNCTION provision_user_workspace(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION provision_user_workspace(uuid, text, text) TO service_role;
REVOKE ALL ON FUNCTION consume_ai_action(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION consume_ai_action(uuid, integer) TO authenticated, service_role;
REVOKE ALL ON FUNCTION refund_ai_action(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION refund_ai_action(uuid, integer) TO service_role;
REVOKE ALL ON FUNCTION reset_monthly_ai_quotas() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION reset_monthly_ai_quotas() TO service_role;
REVOKE ALL ON FUNCTION check_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION check_rate_limit(text, integer, integer) TO service_role;

REVOKE ALL ON FUNCTION handle_new_user_freemium(), enforce_company_limit(), enforce_contact_limit(), enforce_seat_limit() FROM PUBLIC, anon, authenticated;
