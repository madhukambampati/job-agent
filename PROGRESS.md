# Progress

## Current phase
**Phase 1: foundation and first tools. In progress.** The monorepo restructure, the backend removal and the first four tools are done and tested. i18n, country preferences, IndexedDB storage and the résumé opt-in are still open (see "Pending").

## Completed
### Phase 0 (audit)
- Audit: [docs/platform/PHASE0_AUDIT.md](docs/platform/PHASE0_AUDIT.md) (inventory, baseline, findings F1–F10, reuse map)
- Recovery checkpoint: commit `0da096f` on `main`, untouched. The tag `baseline/pre-unified-platform` exists locally only, because the session proxy refused the tag push
- Migration plan: [docs/platform/CAREERKIT_INTEGRATION.md](docs/platform/CAREERKIT_INTEGRATION.md) · Rules: [AGENTS.md](AGENTS.md) · Decisions: [docs/platform/DECISIONS.md](docs/platform/DECISIONS.md) · Risks: [docs/platform/RISK_REGISTER.md](docs/platform/RISK_REGISTER.md)

### Phase 1 (so far)
- **Monorepo (D-003):** pnpm workspaces. The Node job agent moved to `tools/job-agent-local` with history kept (`git mv`). The web app moved from `apps/shipper` to `apps/web`. New packages and modules:
  - `packages/config`: brand from `VITE_BRAND_NAME`.
  - `packages/core`: tool registry and search.
  - `packages/ui`: shared form, print, download and opt-in storage helpers.
  - `modules/everyday-tools`, `modules/file-center` and `tests/e2e`.
- **Backend removed from the web app (D-004, audit F1):**
  - Convex, better-auth, Stripe, the sign-in/sign-up/reset pages, cloud sync, the live-board action and "Write with AI" are gone. The app is fully local.
  - Unused dependencies removed: React Router, Remotion, Playwright, libSQL, Kysely and others.
- **Fake data removed (audit F2, R7):**
  - The real-company sample listings are replaced by six fictional samples. Company names carry "(fictional sample)" and URLs point to `example.com`.
  - Samples are off by default, behind a labelled checkbox.
  - The Find view says live listings are not available yet.
- **Home page:** the tool directory, grouped by category, with accent- and case-insensitive search. Only tools with status `available` are listed.
- **Four new tools** (details in [docs/platform/TOOL_REGISTRY.md](docs/platform/TOOL_REGISTRY.md)):
  - Scientific Calculator Pro: own parser (no `eval`), degrees and radians, memory, history.
  - Regex Tester: runs in a Web Worker with a 1.5-second timeout, so catastrophic patterns cannot freeze the page. Groups, replace preview, JS literal copy.
  - Markdown Editor: GFM via micromark with raw HTML escaped. Remote images are blocked until the user allows them. Exports .md and standalone HTML, and prints to PDF.
  - Invoice Generator: exact decimal money arithmetic (BigInt minor units), tax grouped by rate, print/PDF, JSON save and open, and formula-safe CSV export. Business details are remembered only when the user opts in.
- **Security and privacy:**
  - A Content Security Policy is injected into production builds: no third-party origins, `connect-src 'self'`, `form-action 'none'`.
  - Every e2e test fails on any request to another origin, and on any console error or CSP violation.
  - A footer button clears all site data.
- **Accessibility:**
  - axe checks (WCAG 2.0/2.1 A and AA, serious and critical impact) run on every page, on desktop and mobile.
  - Fixed during this phase: label-in-name on the calculator and Markdown toolbars, task-list checkbox labels, low contrast in the invoice sheet, and the "Tracker" tab label.
  - The careers workspace now follows the OS reduced-motion setting.
- **Tooling:**
  - Lint covers the app, packages, modules and e2e specs.
  - CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs on pnpm: install with a frozen lockfile, typecheck, lint, unit tests, build, e2e on desktop and mobile, job-agent tests, and deterministic evals.

## Actual test results (2026-12-05, after Phase 1 changes, run in this session)
| Suite | Result |
|---|---|
| `pnpm typecheck` (all workspace projects) | Pass |
| `pnpm lint` (99 files: app, packages, modules, e2e) | Pass, 0 problems |
| Unit tests: `packages/core` | 6/6 pass |
| Unit tests: `modules/file-center` (invoice) | 30/30 pass |
| Unit tests: `modules/everyday-tools` (calculator, regex, Markdown) | 86/86 pass |
| `pnpm build` (web app) | Pass |
| E2E + axe, desktop Chromium and mobile Chromium (Pixel 7) | 46/46 pass, on two consecutive full runs |
| `tools/job-agent-local` tests | 67/67 pass (same as baseline) |
| `tools/job-agent-local` deterministic evals | Run completes and all floors are met. The committed `evals/RESULTS.md` was left as it was, because it records an earlier `--llm` run |
| `pnpm audit` (all dependencies) | No known vulnerabilities (baseline: 134 in the web app) |
| Firefox / WebKit | **Blocked:** only Chromium is installed in this environment |
| Real devices and screen readers | **Blocked:** needs manual testing |
| Paid-API eval suites | Not run (they need paid keys, and the hosted site must not use them) |

## Pending (Phase 1)
- i18n framework with English, Telugu and Hindi. All strings are English-only today.
- Country preference setting.
- IndexedDB storage package (`packages/storage`) with backup, restore and "Clear all my data".
  - This also fixes audit F9: the résumé text is still saved to `localStorage` automatically. It should be kept in memory unless the user picks "Remember on this device".
- `docs/platform/JOB_SOURCES.md` and the static job-data pipeline (D-007). This waits for the terms review in R1.
- Cross-browser runs (Firefox, WebKit) in CI.
- Remove shadcn/ui components and dependencies the app never imports (e.g. carousel, OTP input, charts).

## Known defects
- Audit F9 (above): the résumé is persisted without an explicit opt-in.
- `@axe-core/playwright` pulls in a second `playwright-core` (1.65.2) as a peer, next to the pinned 1.63.0. Tests pass, but the versions should be aligned.
- Strings are hard-coded in English.

## Blockers
None for the remaining Phase 1 work. Owner approval is still needed before any deployment, any domain, and any move off the GitHub Pages test site (D-009).

## Cost implications
None. No services or paid APIs were added. Removing Convex, Stripe and paid AI took out every recurring-cost dependency in the web app. Everything runs as static files.

## Next implementation task
1. `packages/storage`: a versioned IndexedDB store with opt-in persistence for the résumé (fixes F9), JSON backup and restore, and "Clear all my data".
2. The i18n framework (en, te, hi).
3. The country preference.
