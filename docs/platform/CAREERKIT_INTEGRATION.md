# CareerKit integration and migration plan

Inputs: [PHASE0_AUDIT.md](PHASE0_AUDIT.md). This plan changes the repository in place. History is preserved, nothing is force-pushed, and `main` changes only through owner-merged pull requests.

## Target layout (adapted from the brief to what exists)

```
apps/
  web/                    ← from apps/shipper (Convex, auth, Stripe and AI removed)
  browser-extension/      ← new (Phase 14), reuses src/submit logic
modules/
  career-kit/             ← pure logic from apps/shipper/src/lib + src/agents/rules.ts + honesty guard + local RAG
  ...                     ← other modules added phase by phase, only when they have working tools
packages/
  ui/ core/ config/ storage/ privacy/ i18n/ validation/ document-engine/ ...  ← created when first needed
pipelines/
  jobs/                   ← ATS normalisers from convex/jobsFeed.ts + src/jobs/fetch.ts
tools/
  job-agent-local/        ← the current Node CLI + local UI + sandbox, kept working as an optional local tool (needs the user's own API key)
tests/ docs/ .github/workflows/
```

Empty module folders are **not** created ahead of time. A module appears when its first working tool does.

## Steps

### Step 1: Toolchain (Phase 1)
**Status (2026-12-05): done.** The job agent's 67 tests pass and its eval floors are met. `pnpm audit` reports no known vulnerabilities.

1. Add `pnpm-workspace.yaml` and a root `package.json` with workspace scripts.
2. `git mv` the root Node tool (`src/`, `ui/`, `tests/`, `evals/`, `config/`, `tsconfig.json`) into `tools/job-agent-local/`. Fix paths. Check that its 67 tests and eval floors still pass. **Acceptance:** the same numbers as the baseline.
3. `git mv apps/shipper apps/web`. Replace the bun lockfile with pnpm. Remove unused dependencies (`react-router-dom`, `remotion`, `@remotion/bundler`, `playwright`, `@libsql/client`, `kysely`, `stripe`, `better-auth`, `@better-auth/*`, `@convex-dev/better-auth`, `convex`) and the dev-only `shipper-ids` plugin. **Acceptance:** build passes, `pnpm audit` has no critical or high findings in shipped code, or every remaining one is documented.

### Step 2: Remove the backend from the web app (Phase 1 and Phase 5)
**Status (2026-12-05):** items 1, 2 and 4 are done (item 2: `packages/storage`, D-017 to D-019). Item 3 (the pipeline) waits for the source-terms review (R1).

1. Delete `convex/`, sign-in, sign-up, password reset, the cloud-sync component and the "Write with AI" action. The app becomes fully guest/local.
2. Replace `localStorage` with a versioned IndexedDB store (`packages/storage`). Sensitive data (résumé text) is kept in memory unless the user picks "Remember on this device". Add backup/restore (JSON, optional AES-GCM encryption) and "Clear all my data".
3. Replace the Convex live-board action. The **pipeline** (GitHub Actions on a schedule) fetches permitted ATS boards and publishes partitioned static JSON (`/data/jobs/{country}/{page}.json`) with source, fetch time and expiry. The browser reads the static files only. No direct browser-to-ATS calls carrying user data.
4. Fix F2: delete the real-company sample listings. If demo data is needed, use obviously fictional companies, label them "Sample", and keep them off by default.

### Step 3: Extract CareerKit logic into `modules/career-kit` (Phase 5)
- Move the pure functions (`dedupe`, evidence matching, résumé sections, tailoring templates) out of React files. Add the hard rules and honesty guard from the Node tool, and the requirement extractor and TF-IDF retriever from `src/rag`.
- Unit-test each with Vitest and port the deterministic eval suites so they run against the browser module too.
- Label every score "estimated match", never an ATS score.

**Status (2026-12-05): done**, except porting the TF-IDF retriever and the deterministic evals (pending). See D-042, D-043.

### Step 4: Sponsorship classifier and filters (Phase 5)
- Evidence-based visa classification: explicitly available / conditional / explicitly unavailable / unknown, with the source sentence quoted. Relocation assistance never implies sponsorship.

**Status (2026-12-05): done** (D-044), with a filter on the Find view.

### Step 5: Extension (Phase 14)
- Port `submit/answers.ts` and the required-field and CAPTCHA gates into an MV3 content script. Add the per-application approval step that the Node submitter lacks (audit F4). Test only against the sandbox employer forms.

## What stays as it is
- `tools/job-agent-local` keeps working for users who run it on their own machine with their own key. It is documented as optional and is never part of the hosted site.
- The `feat/multi-tenant` branch is not merged (it adds a hosted backend).
- The current GitHub Pages test site is not redeployed until the owner approves.

## Risks specific to the migration
See [RISK_REGISTER.md](RISK_REGISTER.md): R1 (job-source permissions), R2 (CORS and freshness of static job data), R5 (loss of cloud sync for existing signed-in users of the test site).
