-- Commercial hardening. Additive. Do not apply this file to production from a sandbox.
-- Apply after 20261223120000_commercial_phase2.sql on a non-production database first.
-- The application still runs if this file has not been applied: revocation falls back to
-- rotating the token, room expiry cannot be saved, and workflow logs omit the new columns.

ALTER TABLE public.proposals
  ADD COLUMN IF NOT EXISTS share_revoked_at timestamptz NULL;

ALTER TABLE public.deal_rooms
  ADD COLUMN IF NOT EXISTS share_revoked_at timestamptz NULL;

ALTER TABLE public.deal_rooms
  ADD COLUMN IF NOT EXISTS share_expires_on date NULL;

ALTER TABLE public.workflow_runs
  ADD COLUMN IF NOT EXISTS attempt_count integer NOT NULL DEFAULT 1;

ALTER TABLE public.workflow_runs
  ADD COLUMN IF NOT EXISTS error_message text NULL;

ALTER TABLE public.workflow_runs
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual';

ALTER TABLE public.workflow_runs
  ADD COLUMN IF NOT EXISTS timezone text NULL;

ALTER TABLE public.workflow_runs
  ADD COLUMN IF NOT EXISTS evaluated_on date NULL;

ALTER TABLE public.workflow_runs DROP CONSTRAINT IF EXISTS workflow_runs_source_check;
ALTER TABLE public.workflow_runs
  ADD CONSTRAINT workflow_runs_source_check CHECK (source IN ('manual', 'schedule'));

ALTER TABLE public.workflow_runs DROP CONSTRAINT IF EXISTS workflow_runs_attempt_check;
ALTER TABLE public.workflow_runs
  ADD CONSTRAINT workflow_runs_attempt_check CHECK (attempt_count BETWEEN 1 AND 10);

CREATE TABLE IF NOT EXISTS public.workflow_schedule_ticks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  local_date date NOT NULL,
  time_zone text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workflow_schedule_ticks_once UNIQUE (user_id, local_date)
);

CREATE TABLE IF NOT EXISTS public.public_share_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL CHECK (char_length(token_hash) = 64),
  ip_hash text NOT NULL CHECK (char_length(ip_hash) = 64),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_public_share_attempts_token_time
  ON public.public_share_attempts (token_hash, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_workflow_schedule_ticks_user
  ON public.workflow_schedule_ticks (user_id, local_date DESC);

ALTER TABLE public.workflow_schedule_ticks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_schedule_ticks FORCE ROW LEVEL SECURITY;
ALTER TABLE public.public_share_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_share_attempts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users see own workflow ticks" ON public.workflow_schedule_ticks;
CREATE POLICY "Users see own workflow ticks" ON public.workflow_schedule_ticks
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "No direct share attempt reads" ON public.public_share_attempts;

REVOKE ALL ON public.workflow_schedule_ticks, public.public_share_attempts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workflow_schedule_ticks TO authenticated, service_role;
GRANT SELECT, INSERT, DELETE ON public.public_share_attempts TO service_role;
