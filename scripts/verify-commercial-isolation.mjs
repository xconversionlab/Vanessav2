/**
 * Disposable, in-memory PostgreSQL (PGlite) regression test.
 * Never contacts an external database. The auth schema is a minimal stub;
 * pgcrypto extension creation is omitted because core gen_random_uuid exists.
 * All historical Vanessa migrations, including real workspace provisioning,
 * policies and triggers, otherwise run unchanged in order.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";

const db = new PGlite({ extensions: { vector, pg_trgm } });
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const token = (char) => char.repeat(64);
const migrations = fileURLToPath(new URL("../supabase/migrations/", import.meta.url));
async function query(sql) { return (await db.query(sql)).rows; }
async function deny(sql, pattern) {
  await assert.rejects(() => db.query(sql), pattern);
}
async function asUser(id) {
  await db.exec(`RESET ROLE; SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${id}',false);`);
}
try {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}', email_confirmed_at timestamptz);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_user::text $$;
    GRANT USAGE ON SCHEMA auth, public TO authenticated, anon, service_role;
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES ('${A}','a@example.invalid',now()),('${B}','b@example.invalid',now());
  `);
  const files = readdirSync(migrations).filter((file) => file.endsWith(".sql")).sort();
  for (const file of files) {
    const sql = readFileSync(migrations + file, "utf8")
      .replace("CREATE EXTENSION IF NOT EXISTS pgcrypto;", "-- core gen_random_uuid available");
    await db.exec(sql);
    console.log("Applied", file);
  }
  const workspaces = await query("SELECT id,owner_user_id FROM public.workspaces");
  const aWs = workspaces.find((w) => w.owner_user_id === A).id;
  const bWs = workspaces.find((w) => w.owner_user_id === B).id;
  const [aQuote,bQuote] = await query(`INSERT INTO public.proposals(user_id,number,title,share_token)
    VALUES ('${A}','TEST-A','Alice','${token("a")}'),('${B}','TEST-B','Bob','${token("b")}')
    RETURNING id,number`);
  await asUser(A);
  assert.deepEqual(await query("SELECT number FROM public.proposals"), [{number:"TEST-A"}]);
  assert.deepEqual(await query("UPDATE public.proposals SET title='Changed' WHERE number='TEST-B' RETURNING id"), []);
  await deny(`INSERT INTO public.proposals(user_id,number,title,share_token) VALUES ('${A}','FREE','Direct','${token("c")}')`, /row-level security/);
  await db.exec(`RESET ROLE; UPDATE public.workspace_subscriptions SET plan_id='studio' WHERE workspace_id='${aWs}';`);
  await asUser(A);
  assert.equal((await query(`INSERT INTO public.proposals(user_id,number,title,share_token) VALUES ('${A}','PAID','Paid','${token("d")}') RETURNING id`)).length,1);
  assert.equal((await query("UPDATE public.proposals SET title='Updated' WHERE number='TEST-A' RETURNING id")).length,1);
  await deny(`INSERT INTO public.proposals(user_id,workspace_id,number,title,share_token) VALUES ('${A}','${bWs}','FORGED','Direct','${token("e")}')`, /row-level security/);
  await deny(`INSERT INTO public.proposals(user_id,number,title,share_token,revision_of) VALUES ('${A}','CROSS-REVISION','Direct','${token("f")}','${bQuote.id}')`, /row-level security/);
  assert.equal((await query(`INSERT INTO public.proposals(user_id,number,title,share_token,revision_of) VALUES ('${A}','OWN-REVISION','Direct','${token("1")}','${aQuote.id}') RETURNING id`)).length,1);
  await deny(`UPDATE public.proposals SET status='accepted', accepted_at=now() WHERE number='TEST-A'`, /Client responses must use/);
  await deny(`INSERT INTO public.workflows(user_id,name,trigger_kind,action_kind) VALUES ('${A}','Studio cannot automate','renewal_due','flag_review')`, /row-level security/);
  const [line] = await query(`INSERT INTO public.proposal_lines(user_id,proposal_id,description,quantity,unit_price_cents,line_cents) VALUES ('${A}','${aQuote.id}','Test',1,100,100) RETURNING id`);
  assert.equal((await query("UPDATE public.proposals SET status='sent',sent_at=now() WHERE number='TEST-A' RETURNING id")).length,1);
  await deny("UPDATE public.proposals SET total_cents=999 WHERE number='TEST-A'", /Issued quotation terms/);
  await deny(`UPDATE public.proposal_lines SET line_cents=999 WHERE id='${line.id}'`, /Issued quotation lines/);
  assert.equal((await query("UPDATE public.proposals SET share_revoked_at=now() WHERE number='TEST-A' RETURNING id")).length,1);
  assert.equal((await query("UPDATE public.proposals SET share_revoked_at=null WHERE number='TEST-A' RETURNING id")).length,1);

  await db.exec("RESET ROLE; SET ROLE service_role");
  assert.equal((await query(`UPDATE public.proposals SET status='accepted',accepted_at=now() WHERE id='${aQuote.id}' RETURNING id`)).length,1);
  await asUser(B);
  assert.deepEqual(await query("SELECT number FROM public.proposals"), [{number:"TEST-B"}]);
  await deny("SELECT * FROM public.public_share_attempts", /permission denied/);
  await db.exec("RESET ROLE; SET ROLE anon");
  await deny("SELECT * FROM public.proposals", /permission denied/);
  await deny("SELECT * FROM public.public_share_attempts", /permission denied/);
  console.log(`PASS: ${files.length} migrations, two-account reads/writes, plan gates, revisions, workspace ownership, client response and anonymous restrictions.`);
} finally {
  await db.close();
}
