-- Module 14 — Migration 00026
-- Universal Sales & Relationship Intelligence OS:
--   * Strictly additive & backward-compatible (preserves all existing
--     CRM records, auth users, founder admins, and Scale/comped rows)
--   * Universal Business Profiles (B2B, B2C, D2C, Hybrid, all industries)
--   * Products & Services Catalogue
--   * Multi-Pipeline Architecture with customizable stages & probabilities
--   * Deals & Opportunities (supporting B2B Companies & B2C Individual Customers)
--   * Deal Items & Deal Autopsies (forensic win/loss analysis)
--   * Meetings & Appointments + Sales Playbooks
--   * International localization (multi-currency, timezone, date formats, custom fields)
--   * Extended universal_search() across deals, catalog, meetings & playbooks

-- ── 1. Additive Extensions to Existing Core CRM Tables ────────────
ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS industry_label text NULL,
  ADD COLUMN IF NOT EXISTS preferred_currency text NOT NULL DEFAULT 'USD',
  ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE contacts
  ADD COLUMN IF NOT EXISTS customer_kind text NOT NULL DEFAULT 'contact',
  ADD COLUMN IF NOT EXISTS company_name_override text NULL,
  ADD COLUMN IF NOT EXISTS address_line1 text NULL,
  ADD COLUMN IF NOT EXISTS city text NULL,
  ADD COLUMN IF NOT EXISTS state_region text NULL,
  ADD COLUMN IF NOT EXISTS postal_code text NULL,
  ADD COLUMN IF NOT EXISTS country text NULL,
  ADD COLUMN IF NOT EXISTS preferred_currency text NOT NULL DEFAULT 'USD',
  ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_contacts_customer_kind'
  ) THEN
    ALTER TABLE contacts
      ADD CONSTRAINT chk_contacts_customer_kind
      CHECK (customer_kind IN ('contact', 'individual_customer', 'both'));
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_contacts_customer_kind
  ON contacts(user_id, customer_kind)
  WHERE is_active = true;

ALTER TABLE lead_imports
  ADD COLUMN IF NOT EXISTS entity_type text NOT NULL DEFAULT 'companies';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_lead_imports_entity_type'
  ) THEN
    ALTER TABLE lead_imports
      ADD CONSTRAINT chk_lead_imports_entity_type
      CHECK (entity_type IN ('companies', 'individual_customers', 'contacts', 'deals', 'catalog_items'));
  END IF;
END;
$$;

-- ── 2. Universal Business Profile ─────────────────────────────────
CREATE TABLE IF NOT EXISTS business_profiles (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id             uuid NOT NULL UNIQUE REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id                  uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,

  business_name            text NOT NULL DEFAULT 'My Business',
  business_model           text NOT NULL DEFAULT 'b2b' CHECK (business_model IN ('b2b', 'b2c', 'd2c', 'hybrid')),
  org_size                 text NOT NULL DEFAULT 'sme' CHECK (org_size IN ('solo', 'freelancer', 'startup', 'sme', 'enterprise')),
  industry_category        text NOT NULL DEFAULT 'general',
  custom_industry          text NULL,
  products_summary         text NULL,
  ideal_customer_profiles  jsonb NOT NULL DEFAULT '[]'::jsonb,
  target_markets           text[] NOT NULL DEFAULT '{}'::text[],
  value_propositions       text[] NOT NULL DEFAULT '{}'::text[],
  typical_deal_min         numeric(14,2) NULL CHECK (typical_deal_min IS NULL OR typical_deal_min >= 0),
  typical_deal_max         numeric(14,2) NULL CHECK (typical_deal_max IS NULL OR typical_deal_max >= 0),
  typical_deal_currency    text NOT NULL DEFAULT 'USD',
  sales_objectives         text[] NOT NULL DEFAULT '{}'::text[],
  brand_tone               text NOT NULL DEFAULT 'consultative' CHECK (brand_tone IN ('consultative', 'warm_editorial', 'direct_executive', 'friendly_casual', 'technical')),
  brand_guidelines         text NULL,

  default_currency         text NOT NULL DEFAULT 'USD',
  operating_currencies     text[] NOT NULL DEFAULT ARRAY['USD']::text[],
  timezone                 text NOT NULL DEFAULT 'UTC',
  date_format              text NOT NULL DEFAULT 'YYYY-MM-DD' CHECK (date_format IN ('YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'DD MMM YYYY')),
  default_country          text NOT NULL DEFAULT '',
  custom_field_definitions jsonb NOT NULL DEFAULT '[]'::jsonb,

  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_business_profiles_user ON business_profiles(user_id);

DROP TRIGGER IF EXISTS trg_business_profiles_updated_at ON business_profiles;
CREATE TRIGGER trg_business_profiles_updated_at
  BEFORE UPDATE ON business_profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE business_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_profiles FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users see own business_profiles" ON business_profiles;
CREATE POLICY "Users see own business_profiles"
  ON business_profiles FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND (business_profiles.workspace_id IS NULL OR EXISTS (SELECT 1 FROM public.workspaces ref WHERE ref.id = business_profiles.workspace_id AND ref.owner_user_id = auth.uid())));

-- ── 3. Products & Services Catalogue ──────────────────────────────
CREATE TABLE IF NOT EXISTS catalog_items (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id        uuid NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  name                text NOT NULL,
  sku                 text NULL,
  item_type           text NOT NULL DEFAULT 'service' CHECK (item_type IN ('product', 'service', 'subscription', 'retainer', 'bundle')),
  category            text NULL,
  description         text NULL,
  unit_price          numeric(14,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  currency            text NOT NULL DEFAULT 'USD',
  billing_interval    text NOT NULL DEFAULT 'one_time' CHECK (billing_interval IN ('one_time', 'monthly', 'quarterly', 'annual', 'custom')),
  target_segments     text[] NOT NULL DEFAULT '{}'::text[],
  key_benefits        text[] NOT NULL DEFAULT '{}'::text[],
  objection_responses jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active           boolean NOT NULL DEFAULT true,

  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),

  fts                 tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(category, '') || ' ' || coalesce(sku, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C')
  ) STORED
);

CREATE INDEX IF NOT EXISTS idx_catalog_items_user ON catalog_items(user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_catalog_items_fts ON catalog_items USING gin(fts);

DROP TRIGGER IF EXISTS trg_catalog_items_updated_at ON catalog_items;
CREATE TRIGGER trg_catalog_items_updated_at
  BEFORE UPDATE ON catalog_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_items FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users see own catalog_items" ON catalog_items;
CREATE POLICY "Users see own catalog_items"
  ON catalog_items FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND (catalog_items.workspace_id IS NULL OR EXISTS (SELECT 1 FROM public.workspaces ref WHERE ref.id = catalog_items.workspace_id AND ref.owner_user_id = auth.uid())));

-- ── 4. Multi-Pipeline Architecture & Stages ───────────────────────
CREATE TABLE IF NOT EXISTS sales_pipelines (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id     uuid NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id          uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  name             text NOT NULL,
  description      text NULL,
  sales_objective  text NULL,
  default_currency text NOT NULL DEFAULT 'USD',
  lost_reasons     text[] NOT NULL DEFAULT ARRAY[
    'Budget or pricing mismatch',
    'Timing or priority shift',
    'Chosen competitor or alternative',
    'No decision / went unresponsive',
    'Requirements or scope mismatch'
  ]::text[],
  is_default       boolean NOT NULL DEFAULT false,
  is_active        boolean NOT NULL DEFAULT true,
  sort_order       integer NOT NULL DEFAULT 0,

  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sales_pipelines_user ON sales_pipelines(user_id, is_active, sort_order);

DROP TRIGGER IF EXISTS trg_sales_pipelines_updated_at ON sales_pipelines;
CREATE TRIGGER trg_sales_pipelines_updated_at
  BEFORE UPDATE ON sales_pipelines
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE sales_pipelines ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_pipelines FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users see own sales_pipelines" ON sales_pipelines;
CREATE POLICY "Users see own sales_pipelines"
  ON sales_pipelines FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND (sales_pipelines.workspace_id IS NULL OR EXISTS (SELECT 1 FROM public.workspaces ref WHERE ref.id = sales_pipelines.workspace_id AND ref.owner_user_id = auth.uid())));

CREATE TABLE IF NOT EXISTS pipeline_stages (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_id            uuid NOT NULL REFERENCES sales_pipelines(id) ON DELETE CASCADE,
  user_id                uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  name                   text NOT NULL,
  sort_order             integer NOT NULL DEFAULT 0,
  default_probability    smallint NOT NULL DEFAULT 25 CHECK (default_probability >= 0 AND default_probability <= 100),
  qualification_criteria text NULL,
  color_token            text NOT NULL DEFAULT 'slate',
  is_won                 boolean NOT NULL DEFAULT false,
  is_lost                boolean NOT NULL DEFAULT false,

  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pipeline_stages_pipeline ON pipeline_stages(pipeline_id, sort_order);

DROP TRIGGER IF EXISTS trg_pipeline_stages_updated_at ON pipeline_stages;
CREATE TRIGGER trg_pipeline_stages_updated_at
  BEFORE UPDATE ON pipeline_stages
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE pipeline_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE pipeline_stages FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users see own pipeline_stages" ON pipeline_stages;
CREATE POLICY "Users see own pipeline_stages"
  ON pipeline_stages FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND (pipeline_stages.pipeline_id IS NULL OR EXISTS (SELECT 1 FROM public.sales_pipelines ref WHERE ref.id = pipeline_stages.pipeline_id AND ref.user_id = auth.uid())));

-- Enforce Free plan 1 active pipeline cap at database layer; Studio+ unlimited.
CREATE OR REPLACE FUNCTION enforce_pipeline_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan_id text;
  v_multi_allowed boolean := false;
  v_count integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text, 1426));
  IF NEW.is_active IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.is_active IS TRUE THEN
    RETURN NEW;
  END IF;

  SELECT ws.plan_id, COALESCE((ws.feature_overrides->>'multi_pipeline')::boolean, (sp.features->>'multi_pipeline')::boolean, ws.plan_id != 'free')
  INTO v_plan_id, v_multi_allowed
  FROM workspaces w
  JOIN workspace_subscriptions ws ON ws.workspace_id = w.id
  JOIN subscription_plans sp ON sp.id = ws.plan_id
  WHERE w.owner_user_id = NEW.user_id
  LIMIT 1;

  IF NOT FOUND THEN
    v_plan_id := 'free';
    v_multi_allowed := false;
  END IF;

  IF v_multi_allowed IS NOT TRUE THEN
    SELECT count(*) INTO v_count
    FROM sales_pipelines
    WHERE user_id = NEW.user_id AND is_active = true;

    IF v_count >= 1 THEN
      RAISE EXCEPTION 'PLAN_LIMIT_EXCEEDED:pipeline_limit:1'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_pipeline_limit ON sales_pipelines;
CREATE TRIGGER trg_enforce_pipeline_limit
  BEFORE INSERT OR UPDATE OF is_active ON sales_pipelines
  FOR EACH ROW EXECUTE FUNCTION enforce_pipeline_limit();

-- ── 5. Deals, Deal Items & Deal Autopsies ─────────────────────────
CREATE TABLE IF NOT EXISTS deals (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id        uuid NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pipeline_id         uuid NOT NULL REFERENCES sales_pipelines(id) ON DELETE RESTRICT,
  stage_id            uuid NOT NULL REFERENCES pipeline_stages(id) ON DELETE RESTRICT,
  company_id          uuid NULL REFERENCES companies(id) ON DELETE SET NULL,
  contact_id          uuid NULL REFERENCES contacts(id) ON DELETE SET NULL,

  title               text NOT NULL,
  amount              numeric(14,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  currency            text NOT NULL DEFAULT 'USD',
  probability         smallint NOT NULL DEFAULT 25 CHECK (probability >= 0 AND probability <= 100),
  expected_close_date date NULL,
  status              text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'won', 'lost')),
  lost_reason         text NULL,
  lost_notes          text NULL,
  won_at              timestamptz NULL,
  lost_at             timestamptz NULL,
  stage_changed_at    timestamptz NOT NULL DEFAULT now(),
  next_step           text NULL,
  qualification_notes text NULL,
  owner_name          text NULL,
  sales_objective     text NULL,
  custom_fields       jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active           boolean NOT NULL DEFAULT true,

  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),

  fts                 tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(next_step, '') || ' ' || coalesce(qualification_notes, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(lost_reason, '') || ' ' || coalesce(lost_notes, '')), 'C')
  ) STORED
);

CREATE INDEX IF NOT EXISTS idx_deals_user_status ON deals(user_id, status, is_active);
CREATE INDEX IF NOT EXISTS idx_deals_pipeline_stage ON deals(pipeline_id, stage_id);
CREATE INDEX IF NOT EXISTS idx_deals_company ON deals(company_id) WHERE company_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_deals_contact ON deals(contact_id) WHERE contact_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_deals_fts ON deals USING gin(fts);

DROP TRIGGER IF EXISTS trg_deals_updated_at ON deals;
CREATE TRIGGER trg_deals_updated_at
  BEFORE UPDATE ON deals
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE deals FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users see own deals" ON deals;
CREATE POLICY "Users see own deals"
  ON deals FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND (deals.workspace_id IS NULL OR EXISTS (SELECT 1 FROM public.workspaces ref WHERE ref.id = deals.workspace_id AND ref.owner_user_id = auth.uid())) AND (deals.pipeline_id IS NULL OR EXISTS (SELECT 1 FROM public.sales_pipelines ref WHERE ref.id = deals.pipeline_id AND ref.user_id = auth.uid())) AND (deals.stage_id IS NULL OR EXISTS (SELECT 1 FROM public.pipeline_stages ref WHERE ref.id = deals.stage_id AND ref.user_id = auth.uid() AND ref.pipeline_id=deals.pipeline_id)) AND (deals.company_id IS NULL OR EXISTS (SELECT 1 FROM public.companies ref WHERE ref.id = deals.company_id AND ref.user_id = auth.uid())) AND (deals.contact_id IS NULL OR EXISTS (SELECT 1 FROM public.contacts ref WHERE ref.id = deals.contact_id AND ref.user_id = auth.uid())));

CREATE TABLE IF NOT EXISTS deal_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  deal_id         uuid NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  catalog_item_id uuid NULL REFERENCES catalog_items(id) ON DELETE SET NULL,

  item_name       text NOT NULL,
  quantity        numeric(12,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price      numeric(14,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  currency        text NOT NULL DEFAULT 'USD',
  notes           text NULL,

  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_deal_items_deal ON deal_items(deal_id);

ALTER TABLE deal_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE deal_items FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users see own deal_items" ON deal_items;
CREATE POLICY "Users see own deal_items"
  ON deal_items FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND (deal_items.deal_id IS NULL OR EXISTS (SELECT 1 FROM public.deals ref WHERE ref.id = deal_items.deal_id AND ref.user_id = auth.uid())) AND (deal_items.catalog_item_id IS NULL OR EXISTS (SELECT 1 FROM public.catalog_items ref WHERE ref.id = deal_items.catalog_item_id AND ref.user_id = auth.uid())));

CREATE TABLE IF NOT EXISTS deal_autopsies (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  deal_id              uuid NOT NULL UNIQUE REFERENCES deals(id) ON DELETE CASCADE,

  summary              text NOT NULL,
  primary_cause        text NOT NULL,
  contributing_factors jsonb NOT NULL DEFAULT '[]'::jsonb,
  missed_signals       jsonb NOT NULL DEFAULT '[]'::jsonb,
  lessons_learned      text[] NOT NULL DEFAULT '{}'::text[],
  reopen_strategy      text NULL,
  confidence           smallint NOT NULL DEFAULT 75 CHECK (confidence >= 0 AND confidence <= 100),

  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_deal_autopsies_user ON deal_autopsies(user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_deal_autopsies_updated_at ON deal_autopsies;
CREATE TRIGGER trg_deal_autopsies_updated_at
  BEFORE UPDATE ON deal_autopsies
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE deal_autopsies ENABLE ROW LEVEL SECURITY;
ALTER TABLE deal_autopsies FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users see own deal_autopsies" ON deal_autopsies;
CREATE POLICY "Users see own deal_autopsies"
  ON deal_autopsies FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND (deal_autopsies.deal_id IS NULL OR EXISTS (SELECT 1 FROM public.deals ref WHERE ref.id = deal_autopsies.deal_id AND ref.user_id = auth.uid())));

-- Link existing activity tables optionally to deals
ALTER TABLE action_items ADD COLUMN IF NOT EXISTS deal_id uuid NULL REFERENCES deals(id) ON DELETE SET NULL;
ALTER TABLE interactions ADD COLUMN IF NOT EXISTS deal_id uuid NULL REFERENCES deals(id) ON DELETE SET NULL;
ALTER TABLE promises ADD COLUMN IF NOT EXISTS deal_id uuid NULL REFERENCES deals(id) ON DELETE SET NULL;
ALTER TABLE emails ADD COLUMN IF NOT EXISTS deal_id uuid NULL REFERENCES deals(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_action_items_deal ON action_items(deal_id) WHERE deal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_interactions_deal ON interactions(deal_id) WHERE deal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_promises_deal ON promises(deal_id) WHERE deal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_emails_deal ON emails(deal_id) WHERE deal_id IS NOT NULL;

-- ── 6. Meetings & Appointments + Sales Playbooks ──────────────────
CREATE TABLE IF NOT EXISTS meetings (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id     uuid NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id          uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id       uuid NULL REFERENCES companies(id) ON DELETE SET NULL,
  contact_id       uuid NULL REFERENCES contacts(id) ON DELETE SET NULL,
  deal_id          uuid NULL REFERENCES deals(id) ON DELETE SET NULL,

  title            text NOT NULL,
  meeting_type     text NOT NULL DEFAULT 'discovery' CHECK (meeting_type IN ('discovery', 'demo', 'negotiation', 'check_in', 'onboarding', 'other')),
  starts_at        timestamptz NOT NULL,
  ends_at          timestamptz NULL,
  timezone         text NOT NULL DEFAULT 'UTC',
  location_or_link text NULL,
  status           text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'canceled', 'no_show')),
  agenda           text NULL,
  notes            text NULL,
  outcome          text NULL,

  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),

  fts              tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(agenda, '') || ' ' || coalesce(notes, '') || ' ' || coalesce(outcome, '')), 'B')
  ) STORED
);

CREATE INDEX IF NOT EXISTS idx_meetings_user_starts ON meetings(user_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_meetings_fts ON meetings USING gin(fts);

DROP TRIGGER IF EXISTS trg_meetings_updated_at ON meetings;
CREATE TRIGGER trg_meetings_updated_at
  BEFORE UPDATE ON meetings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE meetings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users see own meetings" ON meetings;
CREATE POLICY "Users see own meetings"
  ON meetings FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND (meetings.workspace_id IS NULL OR EXISTS (SELECT 1 FROM public.workspaces ref WHERE ref.id = meetings.workspace_id AND ref.owner_user_id = auth.uid())) AND (meetings.company_id IS NULL OR EXISTS (SELECT 1 FROM public.companies ref WHERE ref.id = meetings.company_id AND ref.user_id = auth.uid())) AND (meetings.contact_id IS NULL OR EXISTS (SELECT 1 FROM public.contacts ref WHERE ref.id = meetings.contact_id AND ref.user_id = auth.uid())) AND (meetings.deal_id IS NULL OR EXISTS (SELECT 1 FROM public.deals ref WHERE ref.id = meetings.deal_id AND ref.user_id = auth.uid())));

CREATE TABLE IF NOT EXISTS sales_playbooks (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id            uuid NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id                 uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  catalog_item_id         uuid NULL REFERENCES catalog_items(id) ON DELETE SET NULL,

  title                   text NOT NULL,
  target_segment          text NULL,
  business_model          text NOT NULL DEFAULT 'any' CHECK (business_model IN ('any', 'b2b', 'b2c', 'd2c', 'hybrid')),
  objective               text NULL,
  opening_script          text NULL,
  discovery_questions     text[] NOT NULL DEFAULT '{}'::text[],
  value_points            text[] NOT NULL DEFAULT '{}'::text[],
  objection_handlers      jsonb NOT NULL DEFAULT '[]'::jsonb,
  qualification_checklist text[] NOT NULL DEFAULT '{}'::text[],
  is_active               boolean NOT NULL DEFAULT true,

  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),

  fts                     tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(target_segment, '') || ' ' || coalesce(objective, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(opening_script, '')), 'C')
  ) STORED
);

CREATE INDEX IF NOT EXISTS idx_sales_playbooks_user ON sales_playbooks(user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_sales_playbooks_fts ON sales_playbooks USING gin(fts);

DROP TRIGGER IF EXISTS trg_sales_playbooks_updated_at ON sales_playbooks;
CREATE TRIGGER trg_sales_playbooks_updated_at
  BEFORE UPDATE ON sales_playbooks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE sales_playbooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_playbooks FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users see own sales_playbooks" ON sales_playbooks;
CREATE POLICY "Users see own sales_playbooks"
  ON sales_playbooks FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND (sales_playbooks.workspace_id IS NULL OR EXISTS (SELECT 1 FROM public.workspaces ref WHERE ref.id = sales_playbooks.workspace_id AND ref.owner_user_id = auth.uid())) AND (sales_playbooks.catalog_item_id IS NULL OR EXISTS (SELECT 1 FROM public.catalog_items ref WHERE ref.id = sales_playbooks.catalog_item_id AND ref.user_id = auth.uid())));

-- ── 7. Default Pipeline Provisioner & Additive Plan Flags ─────────
CREATE OR REPLACE FUNCTION provision_default_pipeline(
  p_user_id uuid,
  p_workspace_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pipeline_id uuid;
  v_ws_id uuid := p_workspace_id;
  v_currency text := 'USD';
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'p_user_id is required';
  END IF;

  IF auth.role() <> 'service_role' AND auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;
  IF v_ws_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.workspaces WHERE id=v_ws_id AND owner_user_id=p_user_id) THEN
    RAISE EXCEPTION 'Invalid workspace' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 1426));
  SELECT id INTO v_pipeline_id
  FROM sales_pipelines
  WHERE user_id = p_user_id AND is_active = true
  ORDER BY is_default DESC, sort_order ASC, created_at ASC
  LIMIT 1;

  IF v_pipeline_id IS NOT NULL THEN
    RETURN v_pipeline_id;
  END IF;

  IF v_ws_id IS NULL THEN
    SELECT id INTO v_ws_id FROM workspaces WHERE owner_user_id = p_user_id LIMIT 1;
  END IF;

  SELECT default_currency INTO v_currency
  FROM business_profiles
  WHERE user_id = p_user_id
  LIMIT 1;

  v_currency := COALESCE(v_currency, 'USD');

  INSERT INTO sales_pipelines (
    workspace_id, user_id, name, description, sales_objective, default_currency, is_default, is_active, sort_order
  )
  VALUES (
    v_ws_id,
    p_user_id,
    'Core Sales Pipeline',
    'Flexible revenue pipeline adaptable to B2B, B2C, or service workflows.',
    'Convert qualified prospects cleanly from discovery to closed revenue.',
    v_currency,
    true,
    true,
    1
  )
  RETURNING id INTO v_pipeline_id;

  INSERT INTO pipeline_stages (pipeline_id, user_id, name, sort_order, default_probability, qualification_criteria, color_token, is_won, is_lost)
  VALUES
    (v_pipeline_id, p_user_id, 'New Inquiry', 1, 10, 'Initial interest or inbound/outbound lead identified.', 'slate', false, false),
    (v_pipeline_id, p_user_id, 'Discovery', 2, 25, 'Need, context, and timeline confirmed with the buyer.', 'indigo', false, false),
    (v_pipeline_id, p_user_id, 'Qualified', 3, 50, 'Fit, budget range, and decision path verified.', 'blue', false, false),
    (v_pipeline_id, p_user_id, 'Proposal / Quote', 4, 70, 'Clear pricing or scope delivered for review.', 'amber', false, false),
    (v_pipeline_id, p_user_id, 'Negotiation', 5, 85, 'Commercial terms and delivery details under final review.', 'violet', false, false),
    (v_pipeline_id, p_user_id, 'Closed Won', 6, 100, 'Agreement confirmed or order placed.', 'emerald', true, false),
    (v_pipeline_id, p_user_id, 'Closed Lost', 7, 0, 'Opportunity closed without purchase; record lost reason.', 'rose', false, true);

  RETURN v_pipeline_id;
END;
$$;

-- Additive feature keys on subscription_plans: preserves existing keys and
-- NEVER modifies workspace_subscriptions, Scale comped rows, or pricing.
UPDATE subscription_plans
SET features = (
  '{"multi_pipeline": false, "ai_deal_autopsy": false, "ai_revenue_radar": false, "ai_matchmaker": false, "ai_sales_simulator": false, "sales_playbooks": false, "ask_vanessa_ai": false, "csv_export": false}'::jsonb
  || COALESCE(features, '{}'::jsonb)
)
WHERE id = 'free';

UPDATE subscription_plans
SET features = (
  '{"multi_pipeline": true, "ai_deal_autopsy": true, "ai_revenue_radar": true, "ai_matchmaker": true, "ai_sales_simulator": true, "sales_playbooks": true, "ask_vanessa_ai": true, "csv_export": true}'::jsonb
  || COALESCE(features, '{}'::jsonb)
)
WHERE id IN ('studio', 'team', 'scale');

-- ── 8. Extend universal_search() with Deals, Catalog, Meetings, Playbooks ──
CREATE OR REPLACE FUNCTION universal_search(
  search_query text,
  search_user_id uuid,
  result_limit int DEFAULT 20
)
RETURNS TABLE (
  result_type text,
  result_id uuid,
  result_title text,
  result_subtitle text,
  result_snippet text,
  relevance float
)
LANGUAGE sql STABLE
AS $$
  WITH results AS (
    SELECT
      'company'::text AS result_type,
      c.id AS result_id,
      c.name AS result_title,
      coalesce(nullif(c.industry_label, ''), c.company_type::text) || coalesce(' · ' || nullif(c.city, ''), '') || coalesce(', ' || nullif(c.state, ''), '') AS result_subtitle,
      coalesce(c.ai_summary, c.notes, '') AS result_snippet,
      ts_rank(c.fts, websearch_to_tsquery('english', search_query))::float AS relevance
    FROM companies c
    WHERE c.user_id = search_user_id
      AND c.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'contact'::text,
      ct.id,
      ct.first_name || ' ' || coalesce(ct.last_name, ''),
      CASE WHEN ct.customer_kind = 'individual_customer' THEN 'Individual Customer' ELSE coalesce(ct.title, 'Contact') END || coalesce(' at ' || comp.name, ''),
      coalesce(ct.ai_summary, ct.notes, ''),
      ts_rank(ct.fts, websearch_to_tsquery('english', search_query))::float
    FROM contacts ct
    LEFT JOIN companies comp ON ct.primary_company_id = comp.id
    WHERE ct.user_id = search_user_id
      AND ct.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'deal'::text,
      d.id,
      d.title,
      d.currency || ' ' || d.amount::text || ' · ' || d.status || coalesce(' · ' || comp.name, coalesce(' · ' || ct.first_name, '')),
      coalesce(d.next_step, d.qualification_notes, d.lost_reason, ''),
      ts_rank(d.fts, websearch_to_tsquery('english', search_query))::float
    FROM deals d
    LEFT JOIN companies comp ON d.company_id = comp.id
    LEFT JOIN contacts ct ON d.contact_id = ct.id
    WHERE d.user_id = search_user_id
      AND d.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'catalog_item'::text,
      ci.id,
      ci.name,
      ci.item_type || ' · ' || ci.currency || ' ' || ci.unit_price::text,
      coalesce(ci.description, ci.category, ''),
      ts_rank(ci.fts, websearch_to_tsquery('english', search_query))::float
    FROM catalog_items ci
    WHERE ci.user_id = search_user_id
      AND ci.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'meeting'::text,
      m.id,
      m.title,
      m.meeting_type || ' · ' || to_char(m.starts_at, 'Mon DD, YYYY'),
      coalesce(m.agenda, m.notes, m.outcome, ''),
      ts_rank(m.fts, websearch_to_tsquery('english', search_query))::float
    FROM meetings m
    WHERE m.user_id = search_user_id
      AND m.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'playbook'::text,
      sp.id,
      sp.title,
      coalesce(sp.target_segment, 'Sales Playbook') || ' · ' || sp.business_model,
      coalesce(sp.objective, sp.opening_script, ''),
      ts_rank(sp.fts, websearch_to_tsquery('english', search_query))::float
    FROM sales_playbooks sp
    WHERE sp.user_id = search_user_id
      AND sp.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'interaction'::text,
      i.id,
      coalesce(comp.name, ct.first_name, 'Interaction') || ' — ' || i.channel::text,
      to_char(i.occurred_at, 'Mon DD, YYYY'),
      coalesce(i.ai_summary, i.ai_crm_notes, left(i.quo_summary, 200)),
      ts_rank(i.fts, websearch_to_tsquery('english', search_query))::float
    FROM interactions i
    LEFT JOIN companies comp ON i.company_id = comp.id
    LEFT JOIN contacts ct ON i.contact_id = ct.id
    WHERE i.user_id = search_user_id
      AND i.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'promise'::text,
      p.id,
      coalesce(comp.name, ct.first_name, 'Promise') || ' — ' || p.direction || ' promise',
      p.status || coalesce(', due ' || to_char(p.due_date, 'Mon DD, YYYY'), ''),
      p.text,
      ts_rank(p.fts, websearch_to_tsquery('english', search_query))::float
    FROM promises p
    LEFT JOIN companies comp ON p.company_id = comp.id
    LEFT JOIN contacts ct ON p.contact_id = ct.id
    WHERE p.user_id = search_user_id
      AND p.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'follow_up'::text,
      a.id,
      a.title,
      coalesce(comp.name, ct.first_name, 'Task') || coalesce(', due ' || to_char(a.due_date, 'Mon DD, YYYY'), ''),
      coalesce(a.description, ''),
      ts_rank(a.fts, websearch_to_tsquery('english', search_query))::float
    FROM action_items a
    LEFT JOIN companies comp ON a.company_id = comp.id
    LEFT JOIN contacts ct ON a.contact_id = ct.id
    WHERE a.user_id = search_user_id
      AND a.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'coaching'::text,
      cs.interaction_id,
      coalesce(comp.name, 'Interaction') || ' — coaching (' || cs.overall_score::text || '/10)',
      to_char(cs.created_at, 'Mon DD, YYYY'),
      coalesce(cs.specific_coaching, ''),
      ts_rank(cs.fts, websearch_to_tsquery('english', search_query))::float
    FROM coaching_summaries cs
    LEFT JOIN interactions i ON i.id = cs.interaction_id
    LEFT JOIN companies comp ON comp.id = i.company_id
    WHERE cs.user_id = search_user_id
      AND cs.fts @@ websearch_to_tsquery('english', search_query)

    UNION ALL

    SELECT
      'email'::text,
      e.id,
      coalesce(e.subject, '(no subject)'),
      coalesce(comp.name, e.to_email, '') || ' · ' || e.status,
      coalesce(e.subject, ''),
      CASE WHEN e.subject ILIKE '%' || search_query || '%' THEN 0.5 ELSE 0.1 END::float
    FROM emails e
    LEFT JOIN companies comp ON e.company_id = comp.id
    WHERE e.user_id = search_user_id
      AND e.subject ILIKE '%' || search_query || '%'

    UNION ALL

    SELECT
      'fact_change'::text,
      f.id,
      coalesce(comp.name, ct.first_name, 'Record') || ' — ' || f.field_name || ' changed',
      to_char(f.changed_at, 'Mon DD, YYYY'),
      coalesce(f.old_value, '(none)') || ' → ' || coalesce(f.new_value, '(none)'),
      CASE WHEN f.field_name ILIKE '%' || search_query || '%'
        OR f.old_value ILIKE '%' || search_query || '%'
        OR f.new_value ILIKE '%' || search_query || '%'
        THEN 0.5 ELSE 0.1 END::float
    FROM fact_change_log f
    LEFT JOIN companies comp ON f.company_id = comp.id
    LEFT JOIN contacts ct ON f.contact_id = ct.id
    WHERE f.user_id = search_user_id
      AND (f.field_name ILIKE '%' || search_query || '%'
        OR f.old_value ILIKE '%' || search_query || '%'
        OR f.new_value ILIKE '%' || search_query || '%')
  )
  SELECT * FROM results
  WHERE relevance > 0
  ORDER BY relevance DESC
  LIMIT result_limit;
$$;

-- ── 9. Least-Privilege Grants ─────────────────────────────────────
REVOKE ALL ON business_profiles, catalog_items, sales_pipelines, pipeline_stages, deals, deal_items, deal_autopsies, meetings, sales_playbooks FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON business_profiles, catalog_items, sales_pipelines, pipeline_stages, deals, deal_items, deal_autopsies, meetings, sales_playbooks TO authenticated, service_role;

REVOKE ALL ON FUNCTION provision_default_pipeline(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION provision_default_pipeline(uuid, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION enforce_pipeline_limit() FROM PUBLIC, anon, authenticated;

-- Backward-compatible migration from the earlier industry-neutral release.
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS industry text CHECK (char_length(industry) <= 150);
ALTER TABLE public.workspaces ADD COLUMN IF NOT EXISTS sales_context text CHECK (char_length(sales_context) <= 2000);
UPDATE public.companies SET industry_label=industry WHERE industry_label IS NULL AND industry IS NOT NULL;
INSERT INTO public.business_profiles(workspace_id,user_id,business_name,products_summary)
SELECT id,owner_user_id,name,sales_context FROM public.workspaces WHERE sales_context IS NOT NULL AND btrim(sales_context) <> '' ON CONFLICT DO NOTHING;
