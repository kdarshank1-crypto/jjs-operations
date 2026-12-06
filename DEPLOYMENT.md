# Deployment and integration setup

The local demo needs Node.js and npm. The production connection preview additionally needs a Supabase project, HTTPS hosting, and private environment variables. Test against a staging project before importing operational records.

## Supabase database and authentication

1. Copy `.env.example` to `.env.local`. Set `JJS_DEMO_MODE=false` for local integration checks. The local server demo API is disabled in deployment builds.
2. Create or link a staging Supabase project with the CLI. Apply migrations using `supabase db push`. For local Supabase, run `supabase start` and `supabase db reset` to apply migrations and optional fictional fixtures. Skip the fictional seed for a live database.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Set `SUPABASE_SERVICE_ROLE_KEY` as a private server environment variable. Set `JJS_APP_ORIGIN` to the exact browser origin, including scheme and port where applicable, without a trailing slash.
4. In Supabase Auth, disable self-service signups. Create users administratively and insert their UUIDs in `profiles` with `admin`, `worker`, or `client` and an active flag. Link worker accounts through `employees.profile_id`. Link client accounts in `client_users`. Configure Auth password policy, email delivery, site URL and redirect allowlist.
5. Use Supabase's administrative invite or password reset tools to provision and recover accounts. An invitation and password reset flow inside JJS Operations is future work. The production connection preview accepts provisioned email and password accounts and only admits users with active role mappings.
6. Test access with different worker and client accounts. Check row-level filters, role mappings, session revocation, signed URLs and logging.

[Supabase server-side authentication](https://supabase.com/docs/guides/auth/server-side/creating-a-client) · [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)

## Private evidence storage

The migrations create the private `jjs-evidence` bucket with a 2 MB JPEG limit. Keep direct public access disabled. Production uploads need an authorized server handler that checks assignment, validates and re-encodes the image, writes an immutable UUID-based path, and commits metadata and workflow transitions through a transaction. Handle storage retries and reconcile orphaned objects. The included read endpoint checks RLS ownership and verification before creating a 60-second URL. The retention job deletes the storage object and marks its metadata expired.

## Web Push

1. Generate a VAPID pair once with `npx web-push generate-vapid-keys`. Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`. Use a monitored contact for the subject and keep the private key on the server.
2. Serve the production integration over HTTPS. Sign in and use **Enable device push** from the connected account screen. Permission must come from a user action.
3. Create a new account notification after subscribing. Run the roster job to deliver queued notifications. Confirm receipt while the browser window is closed, within the tested device's operating system and browser capabilities.
4. Verify expiration and retry handling. Push payloads are generic on the lock screen and notification details stay within the workspace.

On Android, use the supported browser's install or Add to Home screen command. On iPhone, open the site in Safari, tap Share, then Add to Home Screen. Launch the saved app before enabling push. Home Screen web push is supported on iOS and iPadOS 16.4 and later. Device support and settings affect delivery. [WebKit Home Screen Web Push](https://webkit.org/blog/13878/)

## Server scheduling and Vercel

For the hosted demonstration, set `JJS_HOSTED_DEMO=enabled` in Vercel and redeploy. The three demo roles share fictional records within the same browser. The browser saves changes and camera evidence in IndexedDB, while the selected role survives a reload in the same tab. The demo is disabled whenever a Supabase URL is configured. Use sample photos and fictional information during the presentation.

Build using `npm run build` and use the Next.js preset on a private staging deployment. Create a random server-side `CRON_SECRET` with at least 32 characters. Use a scheduler that sends `Authorization: Bearer <CRON_SECRET>` on HTTPS GET requests.

| Endpoint | Suggested trigger | Purpose |
| --- | --- | --- |
| `/api/jobs/roster` | Every minute | Materialize recurring sessions, update overdue tasks, and enqueue and deliver duty and document reminders |
| `/api/jobs/retention` | Daily at 16:05 UTC, then retry periodically | Process eligible evidence after 00:00 MYT and recover failed deletions |

Provision active admin and supervisor profiles to receive expiry reminders. In Supabase, store the live expiry dates in `employee_document_expiries` with the linked employee, document type, and expiry date. The scheduler issues one notice per recipient and document expiry, using Malaysia calendar dates. The hosted demo keeps its fictional dates in the browser.

Vercel plan limits may restrict frequency. Configure Vercel Cron if the chosen plan permits the intended interval, or use a private external scheduler. The scheduler must support batch retries and should monitor 503 responses. Retention processes bounded batches, so add runs if more than 40 photos can expire during one scheduled run. Align the batch limit and frequency with real volume and operational policy. [Vercel Cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing)
