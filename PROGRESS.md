# Progress

## Current phase
**Phase 0: existing repository audit. Complete. Waiting for owner confirmation before Phase 1** (a restructure of an existing repository: see "Blockers").

## Completed
- Phase 0 audit: [docs/platform/PHASE0_AUDIT.md](docs/platform/PHASE0_AUDIT.md)
  - Inventory of both products in the repository (Node job-agent; Shipper React web app with Convex backend)
  - Baseline test run (below)
  - Findings against the platform's rules (F1–F10)
  - Reusable components mapped to target modules
  - Architecture recommendations checked against existing code
- Recovery checkpoint: commit `0da096f` (`main`, untouched; parent of this branch). The tag `baseline/pre-unified-platform` exists locally only, because the session proxy refused the tag push
- Migration plan: [docs/platform/CAREERKIT_INTEGRATION.md](docs/platform/CAREERKIT_INTEGRATION.md)
- Permanent rules: [AGENTS.md](AGENTS.md)
- Decisions: [docs/platform/DECISIONS.md](docs/platform/DECISIONS.md) · Risks: [docs/platform/RISK_REGISTER.md](docs/platform/RISK_REGISTER.md)

## Actual test results (2026-12-05, baseline, before any code change)
| Suite | Result |
|---|---|
| Root typecheck | Pass |
| Root Vitest | 67/67 pass (6 files) |
| Deterministic evals | Pass, all floors met |
| Root `npm audit --omit=dev` | 0 vulnerabilities |
| Shipper build | Pass |
| Shipper lint | Fail: 38 errors, 6 warnings |
| Shipper `bun audit` | 134 vulnerabilities (4 critical, 85 high) |
| Shipper tests | None exist |
| Paid-API eval suites | Not run (need paid keys) |

## Pending
Phases 1–20 as listed in the brief. No platform code has been written yet.

## Known defects (existing code)
- Real-company sample job listings shown by default in the web app (F2)
- Web app depends on a Convex backend, accounts, Stripe and paid AI (F1)
- 38 lint errors and no tests in the web app (F7)
- Résumé text saved automatically in `localStorage` (F9)

## Blockers
- **Owner confirmation:** the session was opened on `annapurna-app`, but the brief names `job-agent`. This audit used `job-agent` and left `annapurna-app` untouched. Phase 1 moves files and removes the web app's backend (D-003, D-004), so it waits for the owner to confirm the target.

## Cost implications
None so far. No services added. The removal planned in Phase 1 takes away the Convex, Stripe and paid-AI dependencies.

## Next implementation task
Phase 1, Step 1 in `CAREERKIT_INTEGRATION.md`: pnpm workspace, move the Node tool to `tools/job-agent-local` and re-run its 67 tests, then `apps/shipper` → `apps/web` with unused dependencies removed.
