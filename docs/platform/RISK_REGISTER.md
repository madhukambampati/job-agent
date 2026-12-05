# Risk register

Likelihood and impact: L = low, M = medium, H = high.

| ID | Risk | L | I | Mitigation | Owner decision needed? |
|---|---|---|---|---|---|
| R1 | Job-source terms may not allow redistributing listings (Greenhouse, Lever, Ashby, Workday public endpoints are reachable, but reachable does not mean redistribution is permitted) | M | H | Review each source's terms before the pipeline publishes it; record the outcome in `JOB_SOURCES.md`; link out to the employer's posting instead of copying full descriptions where needed | Yes, before any public data goes live |
| R2 | Static job data goes stale between pipeline runs | H | M | Expiry per record, freshness banner, hide records past their freshness limit, link to the employer board | No |
| R3 | GitHub Actions or Cloudflare Pages free limits change or run out | M | M | Check current limits before configuring; size and file-count checks in CI; pause pipelines when quota runs out | No |
| R4 | Scope: the brief describes 300+ tools and 4 studios. Building breadth too fast produces half-working tools | H | H | Registry status per tool; ship only tested tools; phases have acceptance criteria | No |
| R5 | Removing Convex ends cloud sync and sign-in for any existing users of the public test site | L | M | Test site is labelled as testing; offer JSON export before redeploying | Yes, at redeploy time |
| R6 | Vulnerable dependencies in the web app (134 found at baseline) | H | H | Remove unused packages in Phase 1; `pnpm audit` gate in CI. **Phase 1:** unused packages removed; `pnpm audit` reports no known vulnerabilities (2026-12-05) | No |
| R7 | Real-company sample listings presented as live jobs (audit F2) | H | H | Remove in Phase 1. **Done:** replaced with labelled fictional samples, off by default, `example.com` URLs | No |
| R8 | Browser memory limits for video, OCR and AI on low-end and mobile devices | H | M | Capability detection, size checks before processing, clear warnings | No |
| R9 | Government photo and signature rules change or vary by notification | H | H | Versioned standards registry with source URL, last-verified date, and disabling of stale presets | No |
| R10 | Licences of models, codecs (e.g. H.264/HEVC) and fonts restrict commercial redistribution | M | H | Licence check per dependency in `DEPENDENCY_LICENSES.md` before adoption | No |
| R11 | Auto-submit without per-application approval in the existing submitter (audit F4) is carried into the extension | M | H | Approval step required before reuse; release gate | No |
| R12 | Telugu and Hindi translations are machine-assisted drafts with no native-speaker review; wrong or awkward wording could mislead, especially around data deletion and backups | M | M | Marked `reviewed: false` in code; the settings page tells users they are drafts; tool pages stay in English; the catalogue checker prevents missing keys and broken placeholders. Get native-speaker review before calling them final | No (review needs volunteers or the owner's contacts) |
| R13 | Browser storage can be evicted, and a passphrase-protected backup is unrecoverable if the passphrase is lost | M | M | The settings page warns about eviction and recommends backups; the backup message says the passphrase cannot be recovered | No |
