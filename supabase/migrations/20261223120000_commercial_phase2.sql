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

DROP POLICY IF EXISTS "Users see own proposals" ON public.proposals;
CREATE POLICY "Users see own proposals" ON public.proposals FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND (deal_id IS NULL OR EXISTS (SELECT 1 FROM public.deals ref WHERE ref.id = deal_id AND ref.user_id = auth.uid()))
    AND (company_id IS NULL OR EXISTS (SELECT 1 FROM public.companies ref WHERE ref.id = company_id AND ref.user_id = auth.uid()))
    AND (contact_id IS NULL OR EXISTS (SELECT 1 FROM public.contacts ref WHERE ref.id = contact_id AND ref.user_id = auth.uid()))
    AND (revision_of IS NULL OR EXISTS (SELECT 1 FROM public.proposals ref WHERE ref.id = revision_of AND ref.user_id = auth.uid()))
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
