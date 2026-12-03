# JJS Operations

Cleaning & Facility Management for Jaringan Jaya Solution (M) Sdn. Bhd.

JJS Operations is a local interactive prototype covering the route from a recurring cleaning duty to worker evidence, administrator review, and client visibility. All three portals share the same fictional workspace.

## Run locally

Use Node.js 24 LTS and npm. From this directory run:

```powershell
npm ci
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Choose **Explore Admin Portal**, **Explore Worker Portal**, or **Explore Client Portal**. The header lets you switch roles. To test password sign-in, use admin@jjs.example, worker@jjs.example, or client@jjs.example with the local-only password `JJS-demo-2026`.

The ignored `.jjs-demo` directory stores fictional records, local camera files encoded inside the data store, and session records. In **Admin → Settings → Reset demo data**, confirm the reset to restore the original sample workspace. The demo starts at 11:20 on the current Malaysia date. Advance the clock in Settings to demonstrate reminders and overdue duties.

## Checks

```powershell
npm run lint
npm run typecheck
npm test
npm run test:browser
npm run build
```

Playwright uses installed Microsoft Edge on Windows and Chromium on Linux or macOS. Install Chromium with `npx playwright install chromium` wherever it is needed. Use `JJS_TEST_BROWSER=chromium` to select Chromium on Windows, or use another installed Playwright channel. The test server uses port 3100 and an isolated local data directory.

## Project guide

- [Demo walkthrough](DEMO_GUIDE.md)
- [Architecture](ARCHITECTURE.md)
- [Deployment and integration setup](DEPLOYMENT.md)
- [Feature status](FEATURE_STATUS.md)
- [Pending client questions](CLIENT_QUESTIONS.md)

The logo, palette and company photographs follow the [Jaringan Jaya Solution corporate website](https://jaringanjayasolution.com/) and the supplied brand brochure. Demo evidence images are illustrative. Roster examples adapt supplied working patterns to fictional people and properties. The source PDFs stay outside the repository.
