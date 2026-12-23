-- Commercial phase 2: quotations, deal rooms, renewals, targets, checked workflows.
-- Additive. Do not apply this file to the live production database from a sandbox.
-- Apply with the project's normal migration path (supabase db push) on a non-production database first.

CREATE TABLE IF NOT EXISTS public.proposals (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id      uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  deal_id           uuid NULL REFERENCES public.deals(id) ON DELETE SET NULL,
  company_id        uuid NULL REFERENCES public.companies(id) ON DELETE SET NULL,
  contact_id        uuid NULL REFERENCES public.contacts(id) ON DELETE SET NULL,
  number            text NOT NULL,
  revision_number   integer NOT NULL DEFAULT 1 CHECK (revision_number >= 1),
  revision_of       uuid NULL REFERENCES public.proposals(id) ON DELETE SET NULL,
  title             text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  status            text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'accepted', 'declined', 'superseded', 'expired')),
  currency          text NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  tax_rate          numeric(5,2) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0 AND tax_rate <= 100),
  discount_kind     text NOT NULL DEFAULT 'none' CHECK (discount_kind IN ('none', 'percent', 'amount')),
  discount_value    numeric(14,2) NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  subtotal_cents    bigint NOT NULL DEFAULT 0 CHECK (subtotal_cents >= 0),
  discount_cents    bigint NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  tax_cents         bigint NOT NULL DEFAULT 0 CHECK (tax_cents >= 0),
  total_cents       bigint NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  valid_until       date NULL,
  notes             text NULL,
  share_token       text NOT NULL,
  sent_at           timestamptz NULL,
  accepted_at       timestamptz NULL,
  declined_at       timestamptz NULL,
  client_name       text NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT proposals_number_user UNIQUE (user_id, number),
  CONSTRAINT proposals_share_token_hex CHECK (share_token ~ '^[a-f0-9]{64}$'),
  CONSTRAINT proposals_share_token_unique UNIQUE (share_token),
  CONSTRAINT proposals_discount_bounds CHECK (
    (discount_kind = 'none' AND discount_value = 0)
    OR (discount_kind = 'percent' AND discount_value <= 100)
    OR discount_kind = 'amount'
  )
);

CREATE TABLE IF NOT EXISTS public.proposal_lines (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id      uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  proposal_id       uuid NOT NULL REFERENCES public.proposals(id) ON DELETE CASCADE,
  sort_order        integer NOT NULL DEFAULT 1,
  description       text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 200),
  quantity          numeric(12,3) NOT NULL CHECK (quantity > 0),
  unit_price_cents  bigint NOT NULL CHECK (unit_price_cents >= 0),
  line_cents        bigint NOT NULL CHECK (line_cents >= 0),
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.deal_rooms (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id  uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  deal_id       uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
  title         text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  status        text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'shared', 'closed')),
  share_token   text NOT NULL,
  intro         text NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT deal_rooms_share_token_hex CHECK (share_token ~ '^[a-f0-9]{64}$'),
  CONSTRAINT deal_rooms_share_token_unique UNIQUE (share_token)
);

CREATE TABLE IF NOT EXISTS public.deal_room_items (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id  uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  room_id       uuid NOT NULL REFERENCES public.deal_rooms(id) ON DELETE CASCADE,
  proposal_id   uuid NULL REFERENCES public.proposals(id) ON DELETE SET NULL,
  kind          text NOT NULL CHECK (kind IN ('proposal', 'note', 'milestone', 'decision', 'document')),
  title         text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  body          text NULL,
  sort_order    integer NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customer_commitments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id  uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  company_id    uuid NULL REFERENCES public.companies(id) ON DELETE SET NULL,
  contact_id    uuid NULL REFERENCES public.contacts(id) ON DELETE SET NULL,
  deal_id       uuid NULL REFERENCES public.deals(id) ON DELETE SET NULL,
  title         text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  kind          text NOT NULL CHECK (kind IN ('renewal', 'reactivation', 'repeat')),
  status        text NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'due', 'won_again', 'lost', 'dismissed')),
  renewal_date  date NOT NULL,
  amount        numeric(14,2) NULL CHECK (amount IS NULL OR amount >= 0),
  currency      text NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  notes         text NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sales_targets (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id   uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  label          text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 120),
  currency       text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  period_start   date NOT NULL,
  period_end     date NOT NULL,
  target_cents   bigint NOT NULL CHECK (target_cents >= 0),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sales_targets_period CHECK (period_end >= period_start)
);

CREATE TABLE IF NOT EXISTS public.workflows (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id        uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name                text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  trigger_kind        text NOT NULL CHECK (trigger_kind IN ('deal_stage_unchanged', 'followup_overdue', 'proposal_accepted', 'renewal_due')),
  action_kind         text NOT NULL CHECK (action_kind IN ('create_task', 'flag_review')),
  threshold_days      integer NOT NULL DEFAULT 14 CHECK (threshold_days BETWEEN 1 AND 365),
  requires_approval   boolean NOT NULL DEFAULT true,
  is_active           boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workflow_runs (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id    uuid NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  workflow_id     uuid NOT NULL REFERENCES public.workflows(id) ON DELETE CASCADE,
  dedupe_key      text NOT NULL,
  subject_type    text NOT NULL CHECK (subject_type IN ('deal', 'action_item', 'proposal', 'commitment')),
  subject_id      uuid NOT NULL,
  status          text NOT NULL CHECK (status IN ('pending_approval', 'completed', 'skipped', 'failed')),
  summary         text NOT NULL,
  action_item_id  uuid NULL REFERENCES public.action_items(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  decided_at      timestamptz NULL,
  CONSTRAINT workflow_runs_dedupe UNIQUE (workflow_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_proposals_user_status ON public.proposals(user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_proposals_deal ON public.proposals(deal_id) WHERE deal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_proposal_lines_proposal ON public.proposal_lines(proposal_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_deal_rooms_user ON public.deal_rooms(user_id, status);
CREATE INDEX IF NOT EXISTS idx_deal_rooms_deal ON public.deal_rooms(deal_id);
CREATE INDEX IF NOT EXISTS idx_deal_room_items_room ON public.deal_room_items(room_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_commitments_user_date ON public.customer_commitments(user_id, renewal_date);
CREATE INDEX IF NOT EXISTS idx_sales_targets_user ON public.sales_targets(user_id, period_start);
CREATE INDEX IF NOT EXISTS idx_workflows_user ON public.workflows(user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_workflow_runs_workflow ON public.workflow_runs(workflow_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_proposals_updated_at ON public.proposals;
CREATE TRIGGER trg_proposals_updated_at BEFORE UPDATE ON public.proposals
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
DROP TRIGGER IF EXISTS trg_deal_rooms_updated_at ON public.deal_rooms;
CREATE TRIGGER trg_deal_rooms_updated_at BEFORE UPDATE ON public.deal_rooms
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
DROP TRIGGER IF EXISTS trg_commitments_updated_at ON public.customer_commitments;
CREATE TRIGGER trg_commitments_updated_at BEFORE UPDATE ON public.customer_commitments
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
DROP TRIGGER IF EXISTS trg_sales_targets_updated_at ON public.sales_targets;
CREATE TRIGGER trg_sales_targets_updated_at BEFORE UPDATE ON public.sales_targets
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
DROP TRIGGER IF EXISTS trg_workflows_updated_at ON public.workflows;
CREATE TRIGGER trg_workflows_updated_at BEFORE UPDATE ON public.workflows
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'proposals', 'proposal_lines', 'deal_rooms', 'deal_room_items',
    'customer_commitments', 'sales_targets', 'workflows', 'workflow_runs'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_populate_workspace_id ON public.%I', tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_populate_workspace_id BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION vanessa_private.populate_workspace_id()',
      tbl
    );
  END LOOP;
END;
$$;

ALTER TABLE public.proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proposals FORCE ROW LEVEL SECURITY;
ALTER TABLE public.proposal_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proposal_lines FORCE ROW LEVEL SECURITY;
ALTER TABLE public.deal_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deal_rooms FORCE ROW LEVEL SECURITY;
ALTER TABLE public.deal_room_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deal_room_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.customer_commitments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_commitments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.sales_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_targets FORCE ROW LEVEL SECURITY;
ALTER TABLE public.workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workflows FORCE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_runs FORCE ROW LEVEL SECURITY;

-- A direct subquery on proposals from its own WITH CHECK policy recursively
-- invokes RLS, even when revision_of is null. Scope the lookup to the caller.
CREATE OR REPLACE FUNCTION vanessa_private.owns_commercial_proposal(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.proposals p WHERE p.id = p_id AND p.user_id = auth.uid());
$$;
REVOKE ALL ON FUNCTION vanessa_private.owns_commercial_proposal(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION vanessa_private.owns_commercial_proposal(uuid) TO authenticated;

-- Mirror the commercial app's effective feature flags at the database boundary.
-- Retain read/delete access to one's own records after downgrade; do not allow
-- direct API clients to create or modify premium data or forge a workspace id.
CREATE OR REPLACE FUNCTION vanessa_private.can_write_commercial(p_workspace_id uuid, p_feature text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT COALESCE((
    SELECT CASE
      WHEN s.status IN ('past_due', 'canceled') THEN false
      WHEN jsonb_typeof(s.feature_overrides -> p_feature) = 'boolean'
        THEN (s.feature_overrides ->> p_feature)::boolean
      WHEN jsonb_typeof(sp.features -> p_feature) = 'boolean'
        THEN (sp.features ->> p_feature)::boolean
      ELSE CASE WHEN p_feature = 'workflow_automation' THEN s.plan_id IN ('team', 'scale')
                WHEN p_feature IN ('commercial_proposals', 'retention_intelligence', 'revenue_forecasting')
                  THEN s.plan_id IN ('studio', 'team', 'scale')
                ELSE false END
      END
    FROM public.workspaces w
    JOIN public.workspace_subscriptions s ON s.workspace_id = w.id
    JOIN public.subscription_plans sp ON sp.id = s.plan_id
    WHERE w.id = p_workspace_id AND w.owner_user_id = auth.uid()
  ), false);
$$;
REVOKE ALL ON FUNCTION vanessa_private.can_write_commercial(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION vanessa_private.can_write_commercial(uuid, text) TO authenticated;

DROP POLICY IF EXISTS "Users see own proposals" ON public.proposals;
CREATE POLICY "Users see own proposals" ON public.proposals FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND (deal_id IS NULL OR EXISTS (SELECT 1 FROM public.deals ref WHERE ref.id = deal_id AND ref.user_id = auth.uid()))
    AND (company_id IS NULL OR EXISTS (SELECT 1 FROM public.companies ref WHERE ref.id = company_id AND ref.user_id = auth.uid()))
    AND (contact_id IS NULL OR EXISTS (SELECT 1 FROM public.contacts ref WHERE ref.id = contact_id AND ref.user_id = auth.uid()))
    AND (revision_of IS NULL OR vanessa_private.owns_commercial_proposal(revision_of))
  );

DROP POLICY IF EXISTS "Users see own proposal_lines" ON public.proposal_lines;
CREATE POLICY "Users see own proposal_lines" ON public.proposal_lines FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.proposals ref WHERE ref.id = proposal_id AND ref.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Users see own deal_rooms" ON public.deal_rooms;
CREATE POLICY "Users see own deal_rooms" ON public.deal_rooms FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.deals ref WHERE ref.id = deal_id AND ref.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Users see own deal_room_items" ON public.deal_room_items;
CREATE POLICY "Users see own deal_room_items" ON public.deal_room_items FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.deal_rooms ref WHERE ref.id = room_id AND ref.user_id = auth.uid())
    AND (proposal_id IS NULL OR EXISTS (SELECT 1 FROM public.proposals ref WHERE ref.id = proposal_id AND ref.user_id = auth.uid()))
  );

DROP POLICY IF EXISTS "Users see own customer_commitments" ON public.customer_commitments;
CREATE POLICY "Users see own customer_commitments" ON public.customer_commitments FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND (company_id IS NULL OR EXISTS (SELECT 1 FROM public.companies ref WHERE ref.id = company_id AND ref.user_id = auth.uid()))
    AND (contact_id IS NULL OR EXISTS (SELECT 1 FROM public.contacts ref WHERE ref.id = contact_id AND ref.user_id = auth.uid()))
    AND (deal_id IS NULL OR EXISTS (SELECT 1 FROM public.deals ref WHERE ref.id = deal_id AND ref.user_id = auth.uid()))
  );

DROP POLICY IF EXISTS "Users see own sales_targets" ON public.sales_targets;
CREATE POLICY "Users see own sales_targets" ON public.sales_targets FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users see own workflows" ON public.workflows;
CREATE POLICY "Users see own workflows" ON public.workflows FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users see own workflow_runs" ON public.workflow_runs;
CREATE POLICY "Users see own workflow_runs" ON public.workflow_runs FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.workflows ref WHERE ref.id = workflow_id AND ref.user_id = auth.uid())
    AND (action_item_id IS NULL OR EXISTS (SELECT 1 FROM public.action_items ref WHERE ref.id = action_item_id AND ref.user_id = auth.uid()))
  );

REVOKE ALL ON public.proposals, public.proposal_lines, public.deal_rooms, public.deal_room_items, public.customer_commitments, public.sales_targets, public.workflows, public.workflow_runs FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.proposals, public.proposal_lines, public.deal_rooms, public.deal_room_items, public.customer_commitments, public.sales_targets, public.workflows, public.workflow_runs TO authenticated, service_role;

-- Restrictive checks compose with ownership and relationship policies above.
DO $$
DECLARE
  entry record;
BEGIN
  FOR entry IN SELECT * FROM (VALUES
    ('proposals','commercial_proposals'), ('proposal_lines','commercial_proposals'),
    ('deal_rooms','commercial_proposals'), ('deal_room_items','commercial_proposals'),
    ('customer_commitments','retention_intelligence'), ('sales_targets','revenue_forecasting'),
    ('workflows','workflow_automation'), ('workflow_runs','workflow_automation')
  ) AS features(tbl, feature)
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS commercial_write_entitlement ON public.%I', entry.tbl);
    EXECUTE format(
      'CREATE POLICY commercial_write_entitlement ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (true) WITH CHECK (vanessa_private.can_write_commercial(workspace_id, %L))',
      entry.tbl, entry.feature
    );
  END LOOP;
END;
$$;

-- Client responses are recorded only through the token-validated server action.
-- Normal authenticated writes may still send drafts, revise and revoke links.
CREATE OR REPLACE FUNCTION vanessa_private.guard_commercial_response()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF current_user = 'authenticated' THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status IN ('accepted', 'declined') OR NEW.accepted_at IS NOT NULL OR NEW.declined_at IS NOT NULL OR NEW.client_name IS NOT NULL THEN
        RAISE EXCEPTION 'Client responses must use the shared quotation link' USING ERRCODE = '42501';
      END IF;
    ELSIF (
      (OLD.status IN ('accepted', 'declined') OR NEW.status IN ('accepted', 'declined'))
        AND NEW.status IS DISTINCT FROM OLD.status
      OR NEW.accepted_at IS DISTINCT FROM OLD.accepted_at
      OR NEW.declined_at IS DISTINCT FROM OLD.declined_at
      OR NEW.client_name IS DISTINCT FROM OLD.client_name
    ) THEN
      RAISE EXCEPTION 'Client responses must use the shared quotation link' USING ERRCODE = '42501';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.status <> 'draft' THEN
      IF (to_jsonb(NEW) - ARRAY['status','share_token','share_revoked_at','updated_at']) IS DISTINCT FROM
         (to_jsonb(OLD) - ARRAY['status','share_token','share_revoked_at','updated_at'])
         OR (NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status = 'sent' AND NEW.status = 'superseded')) THEN
        RAISE EXCEPTION 'Issued quotation terms are immutable; create a revision' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION vanessa_private.guard_commercial_response() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_guard_commercial_response ON public.proposals;
CREATE TRIGGER trg_guard_commercial_response BEFORE INSERT OR UPDATE ON public.proposals
  FOR EACH ROW EXECUTE FUNCTION vanessa_private.guard_commercial_response();

CREATE OR REPLACE FUNCTION vanessa_private.guard_commercial_line()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE parent_status text;
BEGIN
  IF current_user = 'authenticated' THEN
    IF TG_OP <> 'INSERT' THEN
      SELECT status INTO parent_status FROM public.proposals WHERE id = OLD.proposal_id;
      IF parent_status IS NOT NULL AND parent_status <> 'draft' THEN
        RAISE EXCEPTION 'Issued quotation lines are immutable; create a revision' USING ERRCODE = '42501';
      END IF;
    END IF;
    IF TG_OP <> 'DELETE' THEN
      SELECT status INTO parent_status FROM public.proposals WHERE id = NEW.proposal_id;
      IF parent_status IS DISTINCT FROM 'draft' THEN
        RAISE EXCEPTION 'Only draft quotation lines can be written' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION vanessa_private.guard_commercial_line() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_guard_commercial_line ON public.proposal_lines;
CREATE TRIGGER trg_guard_commercial_line BEFORE INSERT OR UPDATE OR DELETE ON public.proposal_lines
  FOR EACH ROW EXECUTE FUNCTION vanessa_private.guard_commercial_line();
