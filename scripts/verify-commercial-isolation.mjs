/**
 * Disposable tenant-isolation check. Uses local psql only.
 * Refuses hosted Supabase URLs. Does nothing unless DATABASE_URL is set
 * and psql is installed.
 *
 *   DATABASE_URL=postgres://postgres@127.0.0.1:5432/vanessa_isolation \
 *     node scripts/verify-commercial-isolation.mjs
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const databaseUrl = process.env.DATABASE_URL ?? "";
if (!databaseUrl) {
  console.error("DATABASE_URL is not set. No disposable database was contacted.");
  process.exit(2);
}
if (/supabase\.co|pooler\.supabase/i.test(databaseUrl)) {
  console.error("Refusing to run against a hosted Supabase URL.");
  process.exit(2);
}

const which = spawnSync("psql", ["--version"], { encoding: "utf8" });
if (which.status !== 0) {
  console.error("psql is not installed. The SQL was not executed.");
  process.exit(2);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const phase2 = readFileSync(join(root, "supabase/migrations/20261223120000_commercial_phase2.sql"), "utf8");
const hardening = readFileSync(join(root, "supabase/migrations/20261223180000_commercial_hardening.sql"), "utf8");
const userA = "11111111-1111-4111-8111-111111111111";
const userB = "22222222-2222-4222-8222-222222222222";
const tokenA = "a".repeat(64);
const tokenB = "b".repeat(64);
const tokenC = "c".repeat(64);

const sql = `
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('vanessa.user_id', true), '')::uuid
$$;
CREATE SCHEMA IF NOT EXISTS vanessa_private;
CREATE OR REPLACE FUNCTION vanessa_private.populate_workspace_id()
RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TABLE IF NOT EXISTS public.workspaces (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
CREATE TABLE IF NOT EXISTS public.companies (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL);
CREATE TABLE IF NOT EXISTS public.contacts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL);
CREATE TABLE IF NOT EXISTS public.deals (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL);
CREATE TABLE IF NOT EXISTS public.action_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
END $$;
${phase2}
${hardening}
GRANT USAGE ON SCHEMA public TO authenticated;
INSERT INTO auth.users (id) VALUES ('${userA}'), ('${userB}') ON CONFLICT DO NOTHING;
INSERT INTO public.proposals (user_id, number, title, share_token)
VALUES ('${userA}', 'Q-A-0001', 'A only', '${tokenA}'),
       ('${userB}', 'Q-B-0001', 'B only', '${tokenB}');
SET ROLE authenticated;
SELECT set_config('vanessa.user_id', '${userA}', false);
\\copy (SELECT number FROM public.proposals ORDER BY number) TO STDOUT
`;

const dir = mkdtempSync(join(tmpdir(), "vanessa-iso-"));
const file = join(dir, "check.sql");
writeFileSync(file, sql);
const ran = spawnSync("psql", [databaseUrl, "-v", "ON_ERROR_STOP=1", "-f", file], { encoding: "utf8" });
if (ran.status !== 0) {
  console.error(ran.stderr || ran.stdout);
  process.exit(1);
}
const lines = (ran.stdout || "").split("\n").map((line) => line.trim()).filter(Boolean);
if (!lines.includes("Q-A-0001") || lines.includes("Q-B-0001")) {
  console.error("Unexpected rows:", ran.stdout);
  process.exit(1);
}

const steal = `
SET ROLE authenticated;
SELECT set_config('vanessa.user_id', '${userA}', false);
INSERT INTO public.proposals (user_id, number, title, share_token)
VALUES ('${userB}', 'Q-A-0002', 'stolen', '${tokenC}');
`;
const stealFile = join(dir, "steal.sql");
writeFileSync(stealFile, steal);
const denied = spawnSync("psql", [databaseUrl, "-v", "ON_ERROR_STOP=1", "-f", stealFile], { encoding: "utf8" });
if (denied.status === 0) {
  console.error("User A was allowed to insert a quotation for user B.");
  process.exit(1);
}
console.log("Isolation check passed on the disposable database.");
