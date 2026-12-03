# Architecture

## Local prototype

Next.js App Router renders the workspace. React, TypeScript, Tailwind, Lucide and a shadcn-style Radix button provide the interface. The API receives typed, validated actions. The domain layer owns task transitions, visibility, recurrence, complaints, reminders and retention. The demo store performs atomic file replacement in one local Next.js process. The file store assumes a single process and a small fictional dataset.

```text
Admin, worker and client portals
               |
        Operations route
               |
  Auth + role-scoped domain rules
               |
      Local fictional dataset
```

The demo session uses an opaque eight-hour cookie with HttpOnly and SameSite Strict. The server stores a hash of the token and revokes it on logout or role switch. The browser receives records scoped by account on each state response. Privileged actions perform separate authorization checks. A worker can access their assignments and submissions. A client receives only its properties, sanitized tasks and verified task evidence. Evidence uses an authenticated route and private no-store responses. The service worker caches a public offline page and the logo.

The server demo is limited to loopback under Next.js development mode. The hosted presentation mode is enabled separately and requires a deployment without a Supabase URL. It runs the same domain rules in the browser, stores each browser's workspace in IndexedDB and keeps the selected fictional role in session storage. Its role selector grants access only to that browser's sample data. Production authentication uses the signed-in user's role and membership from PostgreSQL. A future supervisor role is reserved in the schema.

## Recurrence and task history

Schedule templates describe a recurring duty at one cleaning area. Each template can have several independently generated time periods. The Supabase schema models templates, multiple worker assignments, and time periods as separate records. The demo represents recurring site rounds with distinct templates per duty and worker. Gaps represent breaks. Composite areas can represent a documented route covering several physical areas.

Generation uses Asia/Kuala_Lumpur and is idempotent by template, assignment, session and local service date in PostgreSQL. The demo previews 14 days and reconciles an edited template's future scheduled rows. Tasks whose start time has passed and records with activity retain their snapshots. Each task copies its location, assigned worker, times, and instructions independently of the template. The overdue flag is separate from the lifecycle and clears when evidence is received. Late minutes remain on the attempt. Pending review does not trigger the overdue flag.

The first camera capture is saved on the server as a draft when cleaning starts. Workers add an after capture and submit. A rejection creates a new attempt and keeps the earlier submission and verdict. The admin can reassign open work, including corrections. A complaint can link to a relevant historical task and create a corrective task. Verifying the corrective task resolves the linked complaint and raises a client notification.

## Retention

A photo expires at 00:00 MYT one calendar month after its upload date. November 1 uploads become eligible December 1. January 31 uploads become eligible February 28 or 29. The service retains the task, submitted timestamp, review and photo metadata. Storage after deletion is represented as expired.

The optional unresolved-complaint hold is off by default pending confirmation. The Supabase cleanup job claims rows with leases and checks the hold again before calling Storage. Retry records retain the path and can be processed again. A storage delete and SQL update span two services. Claims and repeated deletes support recovery after interruption. A complaint hold activated after the final eligibility check can race a storage delete. Address that small window in production with a coordinated hold policy before enabling the optional exception. The local simulation clears only demo evidence data and preserves the sample assets.

## Production boundary

Supabase migrations define normalized operational tables, foreign keys, business keys, indexes, read scopes, private storage, roster ticks, push outbox leasing and retention leasing. Worker/client/admin filtering is implemented in RLS and restricted functions. Restricted client projections omit employee identifiers and internal instructions. All operational database writes require a server-side service or a narrowly granted transactional routine.

The production connection preview includes server-side Supabase email sign-in, session checks, role lookup, notifications and device subscription. The evidence endpoint checks authorization using the signed-in user's database session and returns a 60-second storage URL. The job routes check a server-only bearer secret. The production operations UI and its transactional mutation adapter must be wired up and tested before real use. The local demo data model stays independent of the production connection preview.

The demo verifies JPEG size and common file markers, detects duplicate evidence with SHA-256 and keeps upload and capture timestamps separately. Device capture is a workflow control. Timestamps and hashes support review. Production still needs full image decoding and re-encoding, cross-instance rate limits, password recovery UX, audit coverage, orphan object cleanup and staged access checks.
