# Commercial pilot readiness

This note covers the hardening on branch `commercial-evolution-revenue-os`. It is not a launch approval. Nothing in this change was merged to `main`, deployed, or applied to a production database. Payments stay off. Two-factor authentication was not added.

## What changed

- Quotation PDFs are multi-page. Page one is the seller name, quotation, lines, and stored totals. The following page is the terms. A long line list continues before the terms page. Totals are the amounts saved on the quotation. If the lines do not add up to the stored subtotal, the PDF says so. There is no logo upload and no brand-color setting, so the page chrome is standard. Characters outside basic Latin become `?`. The PDF is not a tagged accessible file. The client web page is the accessible copy.
- Workflows are evaluated by the existing daily cron at 03:00 UTC (`/api/cron/process-email-queue`), not by a second scheduler. The date used for thresholds is the workspace timezone on the business profile, or UTC if that timezone is missing or invalid. Each workspace is recorded once per local date in `workflow_schedule_ticks` after a successful pass. Creating a task for the same workflow and record is still blocked by the unique run key. A failed task create is kept and retried up to three times total. Runs store source (`manual` or `schedule`), attempt count, timezone, local date, and error text when those columns exist. The job does not send email. At most 100 workspaces are evaluated per run. Manual "Run check" still works and uses the same timezone.
- Public quotation links no longer open drafts or superseded revisions. A sent quote past its valid-until date can be read and cannot be accepted. Acceptance still does not mark the deal won and does not collect payment. "Valid until" is compared with the seller's workspace-local date. Turning a client link off sets `share_revoked_at` when that column exists. If the column is missing, the action rotates the token instead and says so. Deal rooms can store `share_expires_on`. A blank expiry does not expire. Rate limiting allows 30 requests per token per 10 minutes in the current server process, and the same limit in `public_share_attempts` after the hardening migration. The process limit does not cover every instance until that table exists.
- Onboarding is three steps: business, optional first records, confirm. After save, the next screen links to CSV import, a new deal, pipelines, and industry setup. It does not claim that sample data or payment has been created.
- A task-creating workflow stores the run as failed until the task row exists. A crash in between can be retried. It is not stored as completed with no task.
- A new deal room offers your deals by name. It does not ask for a raw id. With no deals, the form stays disabled.

## Database

Apply on a non-production database, in order, if they are not already applied:

1. `supabase/migrations/20261223120000_commercial_phase2.sql`
2. `supabase/migrations/20261223180000_commercial_hardening.sql`

Use the project's normal migration path. Do not paste these into production from a laptop session that has not been reviewed.

The app keeps working before the hardening file is applied, with these gaps: client links can be rotated but not left in an off state, room expiry cannot be saved, workflow log columns are omitted, and the shared rate-limit table is not used.

Generated `src/types/database.ts` was not regenerated. `npm run types:check-drift` will not match until a migrated database is available and `npm run types:generate` is run.

### Rollback

Deploy the previous application revision first if the new pages misbehave. The new columns are nullable or defaulted, so the previous application does not need them.

To remove the hardening objects after you have confirmed nothing in the pilot depends on them:

```sql
DROP TABLE IF EXISTS public.public_share_attempts;
DROP TABLE IF EXISTS public.workflow_schedule_ticks;
ALTER TABLE public.workflow_runs DROP CONSTRAINT IF EXISTS workflow_runs_source_check;
ALTER TABLE public.workflow_runs DROP CONSTRAINT IF EXISTS workflow_runs_attempt_check;
ALTER TABLE public.workflow_runs
  DROP COLUMN IF EXISTS attempt_count,
  DROP COLUMN IF EXISTS error_message,
  DROP COLUMN IF EXISTS source,
  DROP COLUMN IF EXISTS timezone,
  DROP COLUMN IF EXISTS evaluated_on;
ALTER TABLE public.deal_rooms
  DROP COLUMN IF EXISTS share_revoked_at,
  DROP COLUMN IF EXISTS share_expires_on;
ALTER TABLE public.proposals DROP COLUMN IF EXISTS share_revoked_at;
```

Do not drop `proposals` or the other phase 2 tables if a pilot has saved quotations, rooms, renewals, targets, or workflows.

## Environment

No new secret. Existing ones still required for the paths this change touches:

| Variable | Needed for |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Signed-in app |
| `SUPABASE_SERVICE_ROLE_KEY` | Public share links, cron, webhooks |
| `CRON_SECRET` | Daily email queue and workflow evaluation |
| `VANESSA_APP_URL` | Absolute client links. Without it, the app shows a site-relative path |

`VANESSA_PAYMENT_GATEWAY_ENABLED` and `VANESSA_RAZORPAY_ENABLED` stay false. Do not turn them on for this pilot.

## What was verified here

- `npm test`: 21 files, 125 tests passed. That includes quotation PDF pagination and xref offsets, workspace timezone dates, workflow retry limits, public-link hide/revoke/expiry decisions, the 30-attempt rate limit, and the SQL text for forced row-level security.
- `npx tsc --noEmit` passed.
- `npx eslint` on the files touched in this pass reported no findings.
- `npm run build` (Next.js 15.5.20) passed. The build also runs the test script first.

Disposable database, not production and not hosted Supabase: the phase 2 migration and `20261223180000_commercial_hardening.sql` were applied on an embedded PGlite database after a minimal stub (`auth.users`, empty company/contact/deal/action tables, and a no-op workspace trigger). A quotation inserted before the hardening migration was still present afterward, including its total. With the session set to user A, a select returned only user A's quotation. An insert pretending to be user B was rejected by row-level security. `anon` and `authenticated` both received `permission denied` for `public_share_attempts`. This does not replay the full historical migration chain and it is not the hosted project.

## What was not verified here

- No hosted Supabase project was available, so `npm run test:isolation` was not run against a server Postgres. Use that script only with a local `DATABASE_URL`. It refuses `supabase.co` URLs.
- Two live accounts were not signed in through the hosted app. Do that on staging after the migrations.
- Commercial tables are scoped by `auth.uid() = user_id`. A teammate on the same workspace does not automatically see another user's quotations. Team collaboration remains limited by the existing plan flags.
- The daily cron is once per UTC day. It is not 09:00 in the customer's timezone. A missed day is not replayed. More than 100 workspaces with active workflows are not all evaluated in that run.
- Share rate limiting across multiple server instances requires `public_share_attempts`. Until that migration is applied, the limit is per server process only.
- PDF text is basic Latin. There is no e-signature and no payment. The PDF is not tagged for screen readers.
- Email sending, WhatsApp, and conversation-to-revenue were not part of this pass.

## Pilot bar

Suitable for a supervised pilot with a handful of businesses after the two migrations are applied on a staging database, the staging cron secret is set, and one real quotation is downloaded, shared, accepted, revoked, and checked from a second account that must not see it.

Not suitable as an unattended international launch. Do not merge to `main` until staging migration and a two-account check have been done by a person with database access.

## Independent audit follow-up

The unmerged phase-2 migration has been corrected after a complete disposable migration replay exposed recursive proposal RLS on INSERT/UPDATE. The original migration has not been applied to production. If an isolated environment already applied its previous version, recreate that disposable test database (do not manually rewrite production migration history). The corrected policy checks revision ownership via a narrowly scoped private function. Restrictive write policies check the caller's owned workspace and effective commercial entitlement. Normal authenticated writes cannot fabricate recorded client responses or modify issued quotation terms or lines; a revision is required. The public response update rechecks token, expiry value and revocation at write time.

Run `npm run test:isolation` for the reproducible in-memory PGlite test of all 34 repository migrations, including the two commercial migrations. It uses a minimal Supabase auth stub and omits only pgcrypto extension creation (core gen_random_uuid is available). It never connects to a hosted database or uses real customer data. It verifies two-account isolation, cross-account revisions, plan gating and client response restrictions.

Still required: hosted staging, two real signed-in accounts, full API/Auth and client-sharing end-to-end testing, and generated database type regeneration. Workflow tasks now use a deterministic ID per user/workflow/subject, so a unique-key collision recovers the existing task rather than duplicating it. The scheduler still has known capacity and concurrency limitations (e.g. an approval versus dismissal race); hosted cron and concurrency tests remain necessary. Do not market the product as production-ready or merge to main.
