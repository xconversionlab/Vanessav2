# Security Summary

Vanessa V2 has been hardened for commercial multi-tenant SaaS operation while preserving existing founder access (`inboxofprithvi@gmail.com`), Annie's complimentary `scale` subscription (`animiriams97@gmail.com`), pilot containment controls, and disabled Razorpay defaults.

- **Preview & Session Cookie Framing**: Updated HTTP framing headers and session cookie attributes so the application runs safely inside preview iframes without weakening production security headers (`X-Frame-Options: DENY` and `frame-ancestors 'none'` remain active in production).
- **Workspace Data Isolation & Team Collaboration**: Multi-tenant RLS policies cover workspaces, customers, contacts, deals, catalogues, pipelines, emails, promises, meetings, and team invites via `workspace_invites` and `accept_workspace_invite`, with seat limits enforced server-side.
- **Email Safety & Deliverability**: Added signed HMAC-SHA256 one-click unsubscribe links (`/api/unsubscribe`), persisted opt-out tracking (`email_suppressions`), webhook event deduplication (`svix_id`), template ownership verification, and stale send-claim recovery.
- **Payment Gateway & Webhook Verification**: Prepared HMAC-SHA256 Razorpay webhook verification (`/api/webhooks/razorpay`) with event idempotency (`payment_webhook_events`), gated strictly behind `VANESSA_PAYMENT_GATEWAY_ENABLED=true` and `VANESSA_RAZORPAY_ENABLED=true` so paid checkout stays disabled until configured.
- **Privacy, GDPR Data Portability & Account Deletion**: Added Free+ JSON workspace export (`/api/account/export`) and `"DELETE"`-confirmed self-service account deletion under Settings -> Account & Privacy, alongside formula-safe CSV exports (`=`, `+`, `-`, `@`, tab/CR prefix neutralization).
- **Server-Side Limits, Pagination & Reporting**: Added server-paged CRM directories, aggregated multi-currency revenue summaries via database RPC (`get_workspace_currency_summary`), and founder admin usage counts via `get_admin_workspace_usage_counts`.

## PoC Verification

- **TypeScript & Unit Suite (`npm run typecheck && npm test`)**: Passed with 0 type errors and 97/97 passing tests across 17 test files (`vitest run`), including Razorpay gateway flag gating, HMAC webhook signature validation, signed unsubscribe token roundtrips/expiry/tamper rejection, multi-currency subtotal isolation, and CSV formula sanitization.
- **Production Build & Lint (`compile_applet` + `lint_applet`)**: Verified cleanly before restarting the preview server.
- **Live Endpoint Checks**: Verified HTTP responses on `/` (`200` with preview `frame-ancestors` CSP header and no `X-Frame-Options: DENY`), `/pricing` (`200`), `/login` (`200`), `/api/health` (`200`), `/api/unsubscribe` (`400` on missing token), `/api/account/export` (`307` redirect to `/login` when signed out), and `/api/webhooks/razorpay` (`503` while Razorpay gateway is disabled).
