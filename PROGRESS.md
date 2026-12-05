# Progress

## Current phase
**Phase 1: foundation and first tools. Complete in this environment**, except for the items that are blocked here (Firefox/WebKit runs, real devices and screen readers, native-speaker review of the translations) and the job-data pipeline, which waits for the source-terms review (R1). See "Pending".

## Completed
### Phase 0 (audit)
- Audit: [docs/platform/PHASE0_AUDIT.md](docs/platform/PHASE0_AUDIT.md) (inventory, baseline, findings F1–F10, reuse map)
- Recovery checkpoint: commit `0da096f` on `main`, untouched. The tag `baseline/pre-unified-platform` exists locally only, because the session proxy refused the tag push
- Migration plan: [docs/platform/CAREERKIT_INTEGRATION.md](docs/platform/CAREERKIT_INTEGRATION.md) · Rules: [AGENTS.md](AGENTS.md) · Decisions: [docs/platform/DECISIONS.md](docs/platform/DECISIONS.md) · Risks: [docs/platform/RISK_REGISTER.md](docs/platform/RISK_REGISTER.md)

### Phase 1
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
- **Storage, backups and the résumé opt-in (audit F9 fixed):**
  - New `packages/storage`: a versioned IndexedDB key-value store. It falls back to memory when IndexedDB is unavailable (private modes), and repairs a database that lost its object store.
  - The careers workspace (résumé, drafts, tracker) is kept **in memory by default**. It is saved only after the user ticks "Remember my résumé and tracker on this device"; unticking deletes the saved copy (D-017).
  - Workspaces saved by the earlier version in `localStorage` are moved to IndexedDB once, the old key is deleted, and a notice on the Careers page says so and offers "Stop saving and delete it" (D-018).
  - New `/settings` page: what is stored, backup, restore, delete everything. Backups are one JSON file built in the browser, protected by a passphrase by default (PBKDF2-SHA-256 with 600,000 iterations, then AES-256-GCM; D-019). A wrong passphrase or a modified file is reported, never half-restored.
- **Languages (en, te, hi):**
  - New dependency-free `packages/i18n`: English source catalogue with fallback, `{var}` interpolation, plurals through `Intl.PluralRules`, and a catalogue checker for missing keys, unknown keys and placeholder mismatches (D-020).
  - The site shell, home page, Careers storage notices and the settings page are translated into Telugu and Hindi. **These translations are drafts that no native speaker has reviewed yet**, and the settings page says so (R12).
  - Tool pages stay in English for now; their names carry `lang="en"` so screen readers switch voice. Tool search matches English keywords only.
  - The language follows the browser's preference until the user picks one; `<html lang>` is set before first paint.
  - Noto Sans Telugu and Noto Sans Devanagari are self-hosted (OFL-1.1). Each is downloaded only on pages in its language (D-021).
- **Country preference:** a "Country" setting (not set by default, never detected automatically, never sent anywhere). Today it sets the invoice's default currency (D-022). The Careers search's own country field is not linked to it yet.
- **Clean-up:** 44 unused shadcn/ui components and 30 unused dependencies (Radix primitives, recharts, cmdk, vaul, date-fns, react-hook-form and others) removed.
- **Tooling:**
  - Lint covers the app, packages, modules and e2e specs.
  - CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs on pnpm: install with a frozen lockfile, typecheck, lint, unit tests, build, e2e on desktop and mobile, job-agent tests, and deterministic evals.

## Actual test results (2026-12-05, end of Phase 1, run in this session)
| Suite | Result |
|---|---|
| `pnpm typecheck` (all workspace projects) | Pass |
| `pnpm lint` (77 files: app, packages, modules, e2e) | Pass, 0 problems |
| Unit tests: `packages/core` | 6/6 pass |
| Unit tests: `packages/storage` (IndexedDB via fake-indexeddb, backups) | 10/10 pass |
| Unit tests: `packages/i18n` | 6/6 pass |
| Unit tests: `packages/config` (countries) | 4/4 pass |
| Unit tests: `apps/web` (translation catalogues) | 4/4 pass |
| Unit tests: `modules/file-center` (invoice) | 30/30 pass |
| Unit tests: `modules/everyday-tools` (calculator, regex, Markdown) | 86/86 pass |
| `pnpm build` (web app) | Pass |
| E2E + axe, desktop Chromium and mobile Chromium (Pixel 7) | 68/68 pass, on three full runs (two before and one after the dependency clean-up) |
| `tools/job-agent-local` tests | 67/67 pass (same as baseline) |
| `tools/job-agent-local` deterministic evals | Exit 0, all floors met. The committed `evals/RESULTS.md` was left as it was, because it records an earlier `--llm` run |
| `pnpm audit` (all dependencies) | No known vulnerabilities (baseline: 134 in the web app) |
| Font loading check (request log) | English pages load no Indic font; Telugu pages load only Noto Sans Telugu; Hindi pages load only Noto Sans Devanagari |
| Firefox / WebKit | **Blocked:** only Chromium is installed in this environment |
| Real devices and screen readers | **Blocked:** needs manual testing |
| Native-speaker review of Telugu and Hindi | **Blocked:** needs reviewers (R12) |
| Paid-API eval suites | Not run (they need paid keys, and the hosted site must not use them) |

## Pending
- `docs/platform/JOB_SOURCES.md` and the static job-data pipeline (D-007). This waits for the terms review in R1 and belongs to Phase 5.
- Cross-browser runs (Firefox, WebKit) in CI.
- Native-speaker review of the Telugu and Hindi catalogues.
- Translating tool pages, and localised search keywords.
- Linking the Careers search country to the country preference.
- The shared entry chunk grew from about 381 KB to 423 KB (133 KB gzipped), mostly the three message catalogues. Loading the Telugu and Hindi catalogues on demand is a candidate optimisation.

## Known defects
- `@axe-core/playwright` resolves its `playwright-core` peer to 1.65.2 (the version `tools/job-agent-local` uses), next to the pinned 1.63.0 used by the e2e runner. axe imports it for types only, so there is no runtime effect. Forcing one version would break the job agent's own Playwright, so this is left as is.

## Blockers
None for development. Owner approval is still needed before any deployment, any domain, and any move off the GitHub Pages test site (D-009).

## Cost implications
None. No services or paid APIs were added. Removing Convex, Stripe and paid AI took out every recurring-cost dependency in the web app. Everything runs as static files.

## Next implementation task
Phase 2: further everyday, file and student tools, each with unit tests, e2e on desktop and mobile, and an axe check before it is listed.
