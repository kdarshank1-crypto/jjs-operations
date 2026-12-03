# Feature status

| Area | Current status |
| --- | --- |
| Local Admin, Worker, Client portals | Interactive, shared local workspace. Server-enforced access, scoped evidence, demo role switching, password sign-in, logout, persistent data and reset. |
| Hosted presentation | All three demo portals, browser-local sample data and evidence, role switching and reset. Changes persist in the same browser and do not sync across devices. |
| Operations and roster | Employee, client, contract, property, category and cleaning-area forms. Building and floor are part of cleaning area details in the demo. Multi-session recurrence, task generation, one-time work, reassignment, cancellation, daily/weekly/calendar filtering and future schedule edits. |
| Evidence and reviews | Browser camera preview and capture, JPEG compression, before-photo persistence, after-photo upload progress, retry, hash checks, timestamps, approval, rejection, corrective resubmission and verified client visibility. Illustrative evidence is a demo option. |
| Complaints | Site and area filtering, optional camera evidence, task association, internal notes, reassignment, correction tasks, verification and client status timeline. |
| Reminders and retention | Simulated admin clock, role-scoped notifications, calendar-month cleanup, optional complaint hold and retained history. PostgreSQL migrations include roster and retention job functions and the server routes call them. |
| PWA | Manifest, icons, standalone install guidance, offline message, service worker and push receiving. Private responses use no-store. |
| Supabase integration | Prepared schema, SQL fixtures, RLS, restricted client projections, private Storage bucket, signed-image endpoint, and production auth and notification preview. Full production workflow writes and UI wiring are pending. |
| Scheduled jobs and device push | VAPID subscription and dispatch code with queue leases. Requires Supabase, VAPID credentials, HTTPS, scheduled triggers, and a real-device staging check. |
| Optional previews | Attendance and summary reporting use fictional operational records. |
| Client confirmation | Supervisor workflow, locale preferences, evidence exceptions, approved brand source files, full rosters and site-specific photography rules. |

## Known limitations

- Demo storage is scoped to one loopback Next.js process. The demo clock advances through Settings. Client updates appear when reloading or switching roles.
- Fictional avatars start with initials. Profile photos can be captured in the demo. Formal invitations and in-app account recovery are deferred.
- Demo building and floor fields are edited through cleaning areas. The Supabase schema has normalized building and floor entities.
- The current production surface is a connected account and notification preview. Deploying the app does not connect the local operational mutations to Supabase.
- GPS collection and offline photo synchronization are outside the prototype. Physical phone installation, real camera hardware and real Background Push require staging checks.
- Production requires an authorized upload path, image processing hardening, transactional writes, full audit coverage, and an operational/privacy review for Malaysia.
- The server clock and file hashes support workflow review. Site procedures and authorized users remain responsible for the integrity of evidence.
