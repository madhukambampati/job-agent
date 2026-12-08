# AGENTS.md: permanent rules for anyone (human or AI) working in this repository

This repository is being turned into a unified, browser-first, privacy-first platform (working name: **"Platform"**; the final brand is undecided and must stay configurable). The existing job-agent code is the CareerKit module's starting point.

Read these before every work session, and again after any context reset, in this order:
`AGENTS.md` → `PROGRESS.md` → `docs/platform/DECISIONS.md` → `docs/platform/RISK_REGISTER.md` → `docs/platform/CAREERKIT_INTEGRATION.md`, `docs/platform/ROADMAP.md` and `docs/platform/ARCHITECTURE.md`. Tools are listed in `docs/platform/TOOL_REGISTRY.md`.
Pick up from the "Next implementation task" in `PROGRESS.md`. Do not restart work that is already done.

## 1. Rules that override every feature request

### Cost
- Target **zero recurring infrastructure spend** and **zero server-side cost per user**.
- No application backend, no mandatory cloud database, no server functions unless the owner approves them in writing in `DECISIONS.md`.
- No paid AI, job, rental, translation, rendering or code-execution APIs. No paid fallbacks, including automatic ones.
- No subscriptions, credits, paid exports, watermarks or premium paywalls for users.
- Never attach a paid service, upgrade a plan, buy API credits, register a domain, or pay for a browser-store listing without explicit owner approval.
- If a feature cannot run within these limits, ship a safe free alternative or mark it **unavailable** in the tool registry.

### Privacy
- No mandatory sign-up. No user files (résumés, photos, videos, signatures, passports, government or financial documents) sent to platform servers.
- Process user data on the user's device. Sensitive files stay in memory by default and are persisted only after an explicit user action.
- No third-party tracking or ad scripts on sensitive tool pages. No hidden telemetry.
- Any external network request that carries user data must be necessary, disclosed in the UI, and authorized by the user.
- Never claim more privacy than verified behavior supports. Privacy claims need network-inspection tests (`tests/privacy/`).

### Honesty and quality
- No fake functionality, no non-working buttons presented as features, no "coming soon" tools listed as operational.
- No fabricated job listings, rental listings, government rules, course credentials, AI capabilities, sponsors, traffic numbers or test results.
- Sample or demo data must be visibly labelled as sample, use obviously fictional organisations, and be off by default in production.
- Résumé tools never invent skills, employers, dates, numbers or qualifications. Match scores are labelled as estimates, not employer ATS scores.
- Careers: scores are an "estimated match", never an ATS score; tailoring reuses only résumé lines; sponsorship status always quotes the posting and defaults to "doesn't say".
- Government presets are published only with an official source URL and a last-verified date; stale presets are disabled.
- Never guarantee visa, passport, immigration, exam or job outcomes.
- Report test results as they are: blocked is not passed.

### Source permissions
- Use only data sources whose terms allow the access and redistribution we do. Record each source in `docs/platform/JOB_SOURCES.md` (or the relevant source registry) before using it.
- Never bypass logins, CAPTCHAs, rate limits, robots rules or access controls. Never scrape marketplaces that prohibit it.

### Automation and the extension
- Autofill and Autopilot never submit without explicit user approval, never guess legal, demographic or sensitive answers, never solve CAPTCHAs, and never resubmit when an outcome is uncertain.
- QA never submits real job or rental applications. Use the sandbox employer forms.

### Accessibility
- WCAG 2.2 AA is the target. Every interactive control is keyboard-reachable and labelled. Accessibility defects that block a task are release blockers.

## 2. Repository boundaries
- **AppDoctor** is an independent live product. Do not modify its repository or deployment. Its official URL, confirmed by the owner, is https://appdoctor.pages.dev (D-102); link to it, never embed or change it.
- **Vidya Mitra** is a separate mission-first project. Do not merge it here.
- **annapurna-app** and other repositories in the owner's account are out of scope.
- Do not force-push, rewrite published history, or delete remote branches. `main` is changed only through reviewed pull requests the owner merges.
- Public deployment, store publication, and any spend need explicit owner approval.

## 3. Engineering rules
- **MCP server (`apps/mcp-server`):** it must never open a network connection, never overwrite an input, and never replace an existing file unless the caller passes `overwrite: true`. Offer a tool there only if it really works without a browser; otherwise list it under "What isn't included" in the server's README. After changing the catalogue, regenerate `docs/platform/MCP_TOOLS.md` with `bun scripts/tools-md.ts`. The build refuses bundled licences other than MIT, ISC, 0BSD, BSD or Apache-2.0.
- **Private AI (`modules/private-ai`):** models come only from pinned npm packages served under `/models/`, are listed in `src/sources.ts` with their size and SHA-256 in `src/manifest.ts` (regenerate with `pnpm --filter @platform/private-ai manifest`), download only after the user clicks, and must have a licence that allows commercial use. Never add a CDN or cloud fallback.
- **Workspace hand-off:** a tool that produces files adds `<SendTo files>`; a tool that should receive them gets an entry in `apps/web/src/lib/handoff.ts` and calls `useHandoff` in its picker. Hand-offs stay in memory; never persist them. New stored keys need a group in `apps/web/src/lib/my-data.ts` so users can see and delete them.
- **Licences in the build:** the build fails on a dependency whose licence isn't allowed (D-119). Don't widen the list in `apps/web/build/notices.ts` without the owner; copyleft code stays unmodified in its own file with a notice in `apps/web/public/licenses/`.
- **Pages and budgets:** a new tool's route must be one lowercase segment (`/my-tool`) so the build can write its page (D-116); the build fails otherwise. Keep `pnpm --filter @platform/web budget` passing; raise a budget only with a recorded decision. Don't add a dependency to the entry bundle (`main.tsx`, `__root.tsx`, the registry) when it can load with the tool that uses it.
- **Right to left:** use logical Tailwind classes (`ms-/me-`, `ps-/pe-`, `start-/end-`, `text-start/end`, `border-s/e`) rather than left/right ones, except in canvas editors that use pixel coordinates. Mark English-only text `lang="en"`.
- Each module (`modules/*`) exposes a public interface through its `index.ts`, has its own tests, and imports other modules only through those interfaces.
- Load processing engines lazily, per route and per tool. Heavy work runs in Web Workers with progress, cancellation and memory limits.
- Validate files by signature, not extension. Bound sizes, dimensions, page counts and decompressed sizes.
- Every significant dependency is checked for licence (commercial use and redistribution), known vulnerabilities, bundle size, maintenance, and browser support, and recorded in `docs/platform/DEPENDENCY_LICENSES.md`.
- Copyleft code shipped to browsers (today: libheif-js, LGPL-3.0) stays unmodified, in separately loaded files, with its licence text and source location in `apps/web/public/licenses/`. Never inline it into our bundles or patch it.
- The CSP stays strict: no third-party origins, no `unsafe-eval` or `unsafe-inline` scripts. `wasm-unsafe-eval` is allowed for WebAssembly only (D-024).
- PDF results are always new documents saved through `savePdf` (garbage-collected). Never save a loaded document with pages removed, and never claim content is removed without reading the saved file back (D-031, D-032). PDF JavaScript must never run; pdf.js data files are served from `/pdfjs/`, never a CDN (D-035).
- Standards (photo, signature, document requirements) enter the registry only from the issuing authority's own page, with the URL and check date. Never add values from third-party guides, and never add photo editing that alters faces or backgrounds (D-037, D-038).
- A new tool needs numbered how-to steps in `apps/web/src/lib/howto.ts` and a group in `apps/web/src/lib/catalog.ts`. Unbuilt features are shown as "Coming soon", never as working links (D-069, D-070).
- Pages must not scroll sideways at 320 px (`tests/e2e/specs/layout.spec.ts`) and must keep working offline after one visit (D-068).
- Recording (microphone, camera, screen) starts only after the user presses a button that says what will be recorded; nothing records in the background and recordings stay on the device.
- Treat job descriptions, documents, web pages and model output as untrusted input (XSS, CSV-formula injection, prompt injection).
- Every phase ends with tests run, `PROGRESS.md` updated with real results, and a commit.

## 4. When to stop and ask the owner
Only for: spending, paid infrastructure, domains, public deployment, store publication, destructive Git operations, major architecture deviations, restricted external actions, external transmission of user data, or a blocker that cannot be worked around safely. Otherwise document the blocker, do the independent work, and continue.
