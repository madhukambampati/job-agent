# Architecture decisions

Format: ID · date · status · decision · reason. "Proposed" means it is waiting for the owner's go-ahead.

| ID | Date | Status | Decision | Reason |
|---|---|---|---|---|
| D-001 | 2026-12-05 | Accepted | `madhukambampati/job-agent` is the CareerKit repository and the platform monorepo | The only repository with the job, résumé and tracker functionality. The session's attached `annapurna-app` is an unrelated live product and stays untouched |
| D-002 | 2026-12-05 | Accepted | The recovery checkpoint is commit `0da096f` on `main` (left unmodified), and all work happens on a branch | Recoverable; no history rewrite |
| D-003 | 2026-12-05 | Accepted (done in Phase 1) | Transform in place: `apps/shipper` → `apps/web`, Node tool → `tools/job-agent-local`, pnpm workspaces | Preserves history and working features; avoids a duplicate project |
| D-004 | 2026-12-05 | Accepted (done in Phase 1) | Remove Convex, better-auth, Stripe, automations and Shipper AI from the web app | They conflict with the no-backend, no-account and no-paid-AI rules |
| D-005 | 2026-12-05 | Accepted (done in Phase 1) | Keep TanStack Router (already in use, with automatic route splitting). Remove the unused React Router dependency | Avoids two routers; splitting already works |
| D-006 | 2026-12-05 | Accepted (done in Phase 1) | Keep the existing dependency-free external store. Adopt Zustand only if shared state outgrows it | Fewer dependencies |
| D-007 | 2026-12-05 | Proposed | Live job data comes from scheduled GitHub Actions pipelines that publish static JSON. The browser never calls ATS APIs | No server, no CORS dependence, permissions checked in one place |
| D-008 | 2026-12-05 | Accepted (done in Phase 1) | Keep the Node job-agent as an optional local tool that uses the user's own API key. It is never part of the hosted site | Preserves working, tested functionality without breaking the cost rules |
| D-009 | 2026-12-05 | Proposed | Hosting target is Cloudflare Pages (free plan), with limits checked first. No move from the GitHub Pages test site without owner approval | Brief preference; deployment needs approval |
| D-010 | 2026-12-05 | Accepted | Markdown is rendered with micromark + micromark-extension-gfm, with raw HTML and dangerous URL protocols disabled. No HTML sanitiser library | Safe by default (nothing to sanitise because raw HTML is never emitted); small; MIT; loaded only in the Markdown tool's chunk |
| D-011 | 2026-12-05 | Accepted | A strict Content Security Policy is injected as a `<meta>` tag into production builds only (the Vite dev server needs inline scripts) | Static hosting may not allow response headers everywhere; a meta CSP works on any host. Blocks third-party scripts and network calls |
| D-012 | 2026-12-05 | Accepted | Money is computed with BigInt minor units from exact decimal strings, rounding half away from zero, discounts allocated by largest remainder, tax grouped by rate | Floating-point invoices produce visible cent errors |
| D-013 | 2026-12-05 | Accepted | User regular expressions run in a Web Worker that is terminated and restarted after 1.5 s | JavaScript regexes cannot be interrupted on the main thread; catastrophic backtracking would freeze the tab |
| D-014 | 2026-12-05 | Accepted | Personal data is stored only after an explicit opt-in (`useOptInStorage`); turning the option off deletes the stored copy. Non-personal preferences (angle unit, layout) are stored without asking | Matches the "sensitive data persisted only after explicit action" rule |
| D-015 | 2026-12-05 | Accepted | Every tool has Playwright e2e tests on desktop and mobile Chromium, with an axe check (serious and critical, WCAG 2.0/2.1 A and AA) and a guard that fails on foreign-origin requests, console errors or CSP violations | Proves "no upload" and accessibility instead of asserting them |
| D-016 | 2026-12-05 | Accepted | Lint runs from a root `eslint.config.js` that reuses the web app's config across the app, packages, modules and e2e specs | One rule set for all shared code |
