# Phase 0: Audit of the existing repository

Audit date: 2026-12-05. Audited commit: `main` @ `0da096f` ("Streamline Job Agent search, review, and tracker").
Recovery checkpoint: commit `0da096f` on `main`, which this work does not modify (the branch starts from it). A local tag `baseline/pre-unified-platform` was created, but the session proxy refused the tag push. Work continues on branch `claude/unified-platform-architecture-25jo08`.

## 0. Repository identification

- The brief refers to "the job-agent repository containing CareerKit". The string "CareerKit" does not appear anywhere in this repository. `madhukambampati/job-agent` is treated as CareerKit because it is the only repository in the owner's account with job search, résumé and application-tracking functionality.
- The cloud session that ran this audit was attached to `madhukambampati/annapurna-app`, a live restaurant-ordering app with its own Fly.io deployment. It has no CareerKit code and was **not modified**.
- `appdoctor` and `vidya-mitra` exist in the owner's account. Neither was opened or modified.

## 1. What the repository contains

The repository holds two separate products that share no code.

### 1A. `job-agent` (root: `src/`, `ui/`, `tests/`, `evals/`): local Node.js multi-agent tool

| Area | Files | What it really does |
|---|---|---|
| CLI | `src/cli.ts` | `init`, `score`, `run [--dry-run]`, `batch`, `spar`, `ledger list/due/set` |
| Local web UI | `src/ui/server.ts`, `ui/app.html` | Localhost-only chat UI: Find, Applications, Needs you, Profile |
| Discovery | `src/search.ts`, `src/jobs/fetch.ts` | Claude web search restricted to ATS domains, plus Greenhouse, Lever and Ashby posting APIs |
| Hard rules | `src/agents/rules.ts` | Deterministic pre-screen: employment type, title keywords, remote/location, pay floor |
| Evidence RAG | `src/rag/*` | Requirement extraction, résumé chunking, offline TF-IDF embedder, optional Cohere Embed/Rerank |
| Fit agent | `src/agents/filter.ts` | LLM fit score 1–10, gaps, plan |
| Editor + honesty guard | `src/agents/editor.ts` | LLM rewrites; a code guard strips new tools, numbers and scope claims |
| Briefing, sparring | `src/agents/briefing.ts`, `src/agents/sparring.ts`, `src/spar.ts` | Company briefing (web search), mock interview |
| Documents | `src/render.ts`, `src/resume.ts` | Résumé and cover letter rendered to PDF through Playwright |
| Submitter | `src/submit/*` | Playwright fills Greenhouse/Lever forms; stops on CAPTCHA, unknown required fields, and always on Ashby |
| Ledger | `src/agents/ledger.ts` | JSON tracker with dedupe and a daily cap |
| Sandbox | `src/sandbox/*` | 17 fictional postings, fake employer forms, employer inbox, offline model |
| Evals | `src/evals/run.ts`, `evals/*.json` | Honesty, extraction, retrieval, form-answer suites with floors enforced in CI |

Runtime needs: Node ≥ 20, Playwright Chromium, `ANTHROPIC_API_KEY` (paid) for discovery and agents, optional `COHERE_API_KEY` (paid).

### 1B. `apps/shipper`: browser web app (React), exported from the Shipper builder

| Area | Files | What it really does |
|---|---|---|
| Shell, routing | `src/main.tsx`, `src/routes/*` | React 19, TanStack Router (file-based, auto code-splitting), TanStack Query, Tailwind v4, shadcn/ui (Radix) |
| Résumé import | `src/lib/extract-text.ts` | PDF (pdf.js in a worker), DOCX (mammoth), TXT, in the browser. 5 MB cap; rejects scanned PDFs |
| Matching | `src/lib/match.ts`, `src/lib/resume-text.ts` | Dedupe across portals, keyword evidence from résumé sections, missing skills, preference notes |
| Tailoring | `src/lib/tailor.ts` | Deterministic draft cover note and answers from the résumé |
| Tracker | `src/components/tracker-view.tsx`, `application-detail.tsx` | Statuses Saved→Archived, follow-ups, history, submission snapshots |
| Local store | `src/lib/store.ts` | `useSyncExternalStore` store; guest workspace in `localStorage`; cloud sync when signed in |
| Live boards | `src/components/live-boards.tsx`, `convex/jobsFeed.ts` | User adds company boards; a **Convex server action** fetches Greenhouse, Ashby, Lever, Workday |
| Backend | `convex/*` | Convex deployment: better-auth accounts, workspace sync, **Stripe commerce**, scheduled automations, paid "Shipper AI" writing (402 = out of credits) |
| Public test site | README | Built with `--base=/job-agent/` and published to `madhukambampati.github.io/job-agent/` (GitHub Pages) |

### 1C. Other branches
- `feat/multi-tenant` (`a35059c`): adds a hosted multi-user mode (accounts, per-user server instances) to the Node tool. It conflicts with the no-backend rule. **Left untouched**; not merged.

## 2. Baseline results (actual, run 2026-12-05 in the cloud container, Node 22.23.5)

| Check | Command | Result |
|---|---|---|
| Root install | `npm ci` | OK |
| Root typecheck | `npm run typecheck` | **Pass**, 0 errors |
| Root tests | `npx vitest run` | **Pass**: 6 files, 67/67 tests, 24.3 s (includes real-browser sandbox tests) |
| Deterministic evals | `npm run eval -- --ci` | **Pass** (all floors met). TF-IDF retrieval: hit@1 80%, recall@3 86.7%, paraphrase recall@3 60%, "no evidence" 100%. Form answers: 100% on all three metrics |
| Root dependency audit | `npm audit --omit=dev` | 0 vulnerabilities |
| Shipper install | `bun install --frozen-lockfile` | OK, 636 packages |
| Shipper lint | `bun run lint` | **Fail**: 44 problems (38 errors, 6 warnings), mostly `no-explicit-any` |
| Shipper build | `bun run build --base=/job-agent/` | **Pass**, 4.3 s. Largest chunks: 452 KB (pdf.js), 448 KB, 311 KB, 173 KB; pdf worker 1.27 MB |
| Shipper dependency audit | `bun audit` | **134 vulnerabilities (4 critical, 85 high, 40 moderate, 5 low)**, mostly in dependencies the app does not import |
| Shipper tests | none | **No tests exist** for the web app |
| Paid-API suites | `eval` fit / Cohere | **Not run** (they need paid keys, by design) |

The eval run rewrites `evals/RESULTS.md` and `evals/results.json`; those changes were reverted so the baseline commit stays clean.

## 3. Findings against the platform's rules

| # | Finding | Rule affected | Severity |
|---|---|---|---|
| F1 | The Shipper app depends on a Convex backend for auth, sync, the live job feed, Stripe checkout, scheduled automations and paid AI writing | No backend, no cloud DB, no paid AI, no mandatory accounts | Blocker for adoption as-is |
| F2 | `src/data/jobs.ts` sample listings name **real companies** (e.g. Figma) with real-looking LinkedIn, Indeed, Greenhouse and Workday URLs and salaries. `includeSamples` defaults to `true` | No fabricated job listings | High: must be removed or replaced with clearly fictional, labelled, off-by-default samples |
| F3 | The root job-agent requires paid Anthropic (and optionally Cohere) APIs and a Node server with Playwright | No paid AI; browser-first | Cannot ship on the static site. It can stay as an optional local power-user tool |
| F4 | The Node submitter auto-submits when every gate passes, without a per-application approval click | Autopilot must ask explicit approval before every submission | High for the future extension; the logic needs an approval step before it is reused |
| F5 | 134 vulnerable packages in the Shipper tree; unused dependencies include `react-router-dom`, `remotion`, `@remotion/bundler`, `playwright`, `@libsql/client`, `kysely`, `zod` | Supply-chain review | High, mostly fixed by removing unused dependencies |
| F6 | Root uses TypeScript 7 / Vitest 5; Shipper uses TypeScript ~5.8 with bun. Two package managers (npm, bun) | One monorepo toolchain (pnpm) | Medium |
| F7 | No tests for the web app; 38 lint errors | Testing from the start | Medium |
| F8 | Branding is hard-coded ("Job Agent", Shipper logo, lime palette) in components | Centralised, configurable brand | Low |
| F9 | Guest workspace stores the résumé text in `localStorage` automatically | Sensitive data persisted only after explicit action | Medium: move to IndexedDB with an explicit "remember on this device" choice |
| F10 | The dev-only `vite-plugin-shipper-ids` plugin adds tracking attributes | No hidden telemetry | Low (dev only), remove anyway |

## 4. Reusable components

| Component | Source | Reuse decision | Target |
|---|---|---|---|
| Résumé text extraction (PDF/DOCX/TXT) | `apps/shipper/src/lib/extract-text.ts` | Reuse; add file-signature validation and move it into a worker | `packages/document-engine` |
| Section parsing, skill mentions | `apps/shipper/src/lib/resume-text.ts` | Reuse | `modules/career-kit` |
| Dedupe + keyword evidence match | `apps/shipper/src/lib/match.ts` | Reuse; separate pure logic from React hooks | `modules/career-kit` |
| Deterministic tailoring | `apps/shipper/src/lib/tailor.ts` | Reuse; label output as template-based, not AI | `modules/career-kit` |
| Tracker UI + data model | `apps/shipper/src/components/tracker-view.tsx`, `src/lib/store.ts` | Reuse; storage moved to IndexedDB, add CSV export and backup | `modules/career-kit` |
| ATS normalisers (Greenhouse/Lever/Ashby/Workday) | `apps/shipper/convex/jobsFeed.ts`, `src/jobs/fetch.ts` | Reuse as **pipeline** code run by GitHub Actions, not in a server | `pipelines/jobs` |
| Skill vocabulary, salary parsing, HTML stripping | `apps/shipper/convex/jobsFeed.ts` | Reuse; harden HTML sanitising | `pipelines/jobs`, `packages/validation` |
| Hard rules | `src/agents/rules.ts` | Reuse (pure function) | `modules/career-kit` |
| Honesty guard | `src/agents/editor.ts` (guard part) | Reuse (pure, eval-tested); used to check any résumé suggestion | `modules/career-kit` |
| Requirement extraction + TF-IDF embedder + retriever | `src/rag/*` (local parts) | Reuse; it runs without keys, so it fits in the browser | `modules/career-kit` / `packages/ai-engine` |
| Form-answer resolution + required-field gate + CAPTCHA detection | `src/submit/answers.ts`, `form.ts` | Reuse logic for the MV3 extension, adding a per-submission approval step | `apps/browser-extension` |
| Sandbox employer forms + inbox | `src/sandbox/*` | Reuse as the QA harness for autofill and Autopilot | `tests/fixtures` |
| Eval harness | `src/evals/*`, `evals/*.json` | Keep, run in CI | `tests/` |
| shadcn/ui primitives, theme provider | `apps/shipper/src/components/ui/*` | Reuse the parts in use, as the start of `packages/ui` | `packages/ui` |
| Convex auth, commerce, automations, AI, cloud sync | `apps/shipper/convex/*` | **Remove** from the platform app (F1) | n/a |

## 5. Architecture decisions checked against the repository

| Brief recommendation | Assessment |
|---|---|
| React + TypeScript + Vite | Already used by the Shipper app. **Keep.** |
| Tailwind + accessible components | Tailwind v4 + Radix/shadcn already in place. **Keep.** |
| Router with route-level splitting | TanStack Router with `autoCodeSplitting` already works. **Keep it** instead of adding React Router (already an unused dependency, to be removed) |
| Zustand | The existing store is a small `useSyncExternalStore` implementation without dependencies. Keep it for CareerKit; adopt Zustand only if shared state outgrows it |
| pnpm workspaces | pnpm is available. Adopt it and drop bun and npm lockfiles in Phase 1 |
| Vitest + Playwright | Already used at the root. **Keep.** |
| Cloudflare Pages | The Shipper app is static once Convex is removed, so it fits. The current public test site is on GitHub Pages; a move needs owner approval (public deployment) |
| GitHub Actions pipelines | CI already runs there; the job feed can move from the Convex action to a scheduled workflow |

## 6. Migration plan

See [CAREERKIT_INTEGRATION.md](CAREERKIT_INTEGRATION.md).
