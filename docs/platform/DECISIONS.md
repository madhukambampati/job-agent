# Architecture decisions

Format: ID · date · status · decision · reason. "Proposed" means it is waiting for the owner's go-ahead.

| ID | Date | Status | Decision | Reason |
|---|---|---|---|---|
| D-001 | 2026-12-05 | Accepted | `madhukambampati/job-agent` is the CareerKit repository and the platform monorepo | The only repository with the job, résumé and tracker functionality. The session's attached `annapurna-app` is an unrelated live product and stays untouched |
| D-002 | 2026-12-05 | Accepted | The recovery checkpoint is tag `baseline/pre-unified-platform` on `0da096f`, and all work happens on a branch | Recoverable; no history rewrite |
| D-003 | 2026-12-05 | Proposed | Transform in place: `apps/shipper` → `apps/web`, Node tool → `tools/job-agent-local`, pnpm workspaces | Preserves history and working features; avoids a duplicate project |
| D-004 | 2026-12-05 | Proposed | Remove Convex, better-auth, Stripe, automations and Shipper AI from the web app | They conflict with the no-backend, no-account and no-paid-AI rules |
| D-005 | 2026-12-05 | Proposed | Keep TanStack Router (already in use, with automatic route splitting). Remove the unused React Router dependency | Avoids two routers; splitting already works |
| D-006 | 2026-12-05 | Proposed | Keep the existing dependency-free external store. Adopt Zustand only if shared state outgrows it | Fewer dependencies |
| D-007 | 2026-12-05 | Proposed | Live job data comes from scheduled GitHub Actions pipelines that publish static JSON. The browser never calls ATS APIs | No server, no CORS dependence, permissions checked in one place |
| D-008 | 2026-12-05 | Proposed | Keep the Node job-agent as an optional local tool that uses the user's own API key. It is never part of the hosted site | Preserves working, tested functionality without breaking the cost rules |
| D-009 | 2026-12-05 | Proposed | Hosting target is Cloudflare Pages (free plan), with limits checked first. No move from the GitHub Pages test site without owner approval | Brief preference; deployment needs approval |
