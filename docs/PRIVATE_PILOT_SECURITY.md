# Private pilot: operational policy

Existing verified users retain their individual CRM access and assigned subscriptions. No public signup, paid checkout, shared workspace invites or outbound email delivery is currently offered. Email drafts remain available. The production database contains a temporary signup INSERT guard and a queue-claim guard; old deployments cannot bypass them.

Do not remove either guard until:
- verified Supabase Auth settings and invitation/registration controls are tested against direct API calls;
- sender identity, privileged approval and immutable send events, suppression, unsubscribe, bounce/complaint handling, safe HTML/plain text, delivery retry and idempotency are implemented and tested;
- workspace-scoped RLS and invite acceptance are implemented before advertising shared seats;
- a payment provider and signed webhook are implemented before charging.

Founder access uses founder_admins.user_id and confirmed email, not environment email allowlists.

Remaining work: independent authenticated browser smoke tests, provider delivery tests, account export/deletion, pagination/aggregate correctness, grounded AI briefs, CI database migration and RLS regression tests. Do not label the application commercially production-ready until these gates are met.
