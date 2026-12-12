# Toolkit premium UX implementation

Owner request: 11 December 2026. Implementation branch: `codex/toolkit-premium-ux-20261211`. Baseline: `afc85d6f9281e0b05fc7a098e625d5d93f790855`, tree `ce3f600f78d6d39245ec310f9a0429fb5a42f6db`. Existing preview only; no production release or `main` merge is authorized. AppDoctor remains outside all changes.

## Reference review and precedence

Read all 16 pages of the supplied Toolkit End-User UX + Multilingual Feedback, including every rendered page, embedded screenshot, defect register, journey, acceptance criterion and Appendices A-D. Appendix C supersedes B. The owner's explicit requirements further specify accessible primary teal `#0F766E`, retaining bright teal for accents, and preserving non-destructive compression defaults. Mockup Pro/AI badges, fabricated progress/traffic, unavailable tools, competitor content and guessed domains will not be copied. The supplied report's results are evidence, not this implementation's test results.

## Baseline architecture and inventory

- React 19, Vite 7 and TanStack file routes; `apps/web` and reusable `modules/*`, with shared packages and no application backend. Keep processing engines and existing routes.
- Registry: `apps/web/src/lib/registry.ts`; **309 available routes = 238 base tools + 71 shortcut pages**. The report's 235-tool headline excludes the three added manual watermark tools. Six additional static routes, the home page and 404 yield 317 built root HTML pages; known learning routes have 34 slash/non-slash HTML aliases. Category groups can overlap; their sums are not a distinct-tool count.
- Theme: `apps/web/src/index.css` CSS variables; shell in `components/shell`, shared tool template `lib/ToolPage.tsx`, UI in `packages/ui`.
- Locales: English source plus lazy Telugu, Hindi, Spanish and Arabic catalogues in `apps/web/src/i18n`; helpers/provider in `packages/i18n`. Tool interiors remain mostly English at baseline; draft disclosure must stay honest until measured coverage improves.
- File engines: image decoding/workers, PDF engines/pdf.js, mediabunny/WebCodecs media, local OCR model store. No heavy engine or model should load on the homepage.
- Offline: `apps/web/sw/sw-template.js` and Vite-generated manifest; canonical navigation caching, hashed assets and explicit model consent remain.
- Data: `packages/storage` (IndexedDB and encrypted backups), `packages/core/usage.ts` (favourites and tab-default recents), in-memory `handoff.ts`, opt-in studio assets and workspaces. New saved data must appear in My data and backups.
- Baseline tests: 728 shared module/web tests passed; production build/web types passed. Focused trust/storage/audit/watermark/navigation suite: 73 passed, one intentional viewport skip. Global typecheck initially stopped because the optional local job agent's pinned TypeScript 7.0.2 files were missing from this local installation; record dependency repair separately from source defects.
- Reproduction: accepted-confirm plain/protected fresh-profile restore, wrong passphrase, PDF redaction, invoice printing and saved watermark/video outputs pass existing checks. Native restore confirmation can be dismissed without status feedback. Independent PDF reproduction: 1,049 input bytes became 10,545 output bytes (1005% of original), with no growth warning. Saved output reopened as a valid one-page PDF. Captured 21 existing baseline screens; seven requested surfaces do not exist yet and are explicitly marked absent in the capture manifest.

## Ordered delivery ledger

Every row remains pending until implemented and verified. Partial delivery must name remaining work; no row can be omitted silently.

| Batch | Owner sections | Required work | State / verification |
|---|---|---|---|
| 0 | 1-5 | Complete reference review, architecture/inventory, branch, baseline, independent defect reproductions, before captures | Complete for available baseline; 16 reference pages reviewed, 21 before views, 728 unit and 73 browser passes; global types initially blocked by missing local dependency files |
| 1a | 6 | Validated plain/encrypted restore, in-page confirmation, success summary, corruption/version errors, transactional KV replace, rollback and interrupted-operation recovery | Implemented and locally verified: strict schema/KDF validation, in-page review, atomic KV replace + local-setting rollback/recovery journal; current-tab workspace writes paused until reload. Cross-tab concurrent writes are not transactional. 16 storage unit checks, fresh-profile desktop/mobile browser coverage pass. |
| 1b | 7 | Shared actual size/target result accounting; original primary when compression grows; PDF/image/video/audio audit and output integrity | Implemented and locally verified: shared actual-byte savings/target accounting; originals primary on growth/no reduction/missed target; saved PDF/video readback. Core 19 tests pass. Focused corrected trust/output/browser suite 42 passed, final restore/growth rerun 12 passed plus corrected missed-target rerun 2 passed. Full release regression remains batch 12. |
| 1c | 8-9 | Honest repair naming/aliases, compare/zoom, controls/rounding/handles, progress/reset/undo/retry/authorized-use; evaluate local inpainting; preserve redaction/print and codec disclosure | Implemented and locally verified: real compare/zoom, 44 px move/resize handles, keyboard/numeric alternatives rounded to 0.1%, progress, original downloads, reset/undo/retry and authorized-use limitations. Legacy remover routes/aliases retained. Local inpainting feasibility is documented; no unverified AI/model shipped. All 16 saved-output/offline/cancel/privacy browser checks plus 2 handle checks pass; image module 76 unit tests pass. |
| 2 | 10-11 | Navy/teal/amber tokens, light/dark contrast, consistent typography/cards/focus/dialogs/results, remove legacy decorative purple | Shared tokens implemented: selected light/dark palette, AA primary pair, stronger input boundaries, 44 px shared buttons, reduced motion, neutral/teal category/studio surfaces. All 4 theme/viewport cases pass (five pages × nine widths, both browser projects); portal checks 8 passed/1 viewport skip after corrected lazy-tool wait. Full route/visual validation remains batches 11–12. |
| 3 | 12-14 | Task-first hero/search/drop, privacy, discovery, returning tools, direct quick actions, categories/studios/creator/learning/ecosystem, sponsor last; no empty first-visit sections | Pending |
| 4 | 15-16 | Signature-validated smart file drop, compatible actions and batch/mixed selection; in-memory handoff to implemented tools and recoverable lost-file states | Pending |
| 5 | 17-21 | Two real-link marquee rows with pause/reduced-motion/offscreen/hidden controls; truthful bounded mini-demos and restrained micro-interactions; motion JS under 10 KB | Pending |
| 6 | 22-23 | Local aliases/synonyms/localized intent/live results/alternatives and keyboard search; collapsible sidebar, workspace width, consistent recents with individual removal | Pending |
| 7 | 24-25 | Shared select/configure/preview-download flow, private-file reassurance, material warnings, accessible status/results, useful next actions and mobile result focus | Pending |
| 8 | 26-34 | PDF ordering/thumbnails/preview; compression modes; converter results; direct invoice PDF/currency/quick mode; Photo text/crop/undo; Design text safety/guidance; quick/advanced video; passport upload order; independent localized finance calculations | Pending |
| 9 | 35-36 | Main tool/studio/output localization, searchable translated metadata, all five scripts/RTL/fonts/numbers/dates; original 65-combination matrix and measured >=90% sampled main-content target; retain draft-quality disclosure | Pending |
| 10 | 37-39 | Original quality-controlled hooks/scripts/ideas/captions/hashtags, filters/copy/favourites/customization; storyboard/shot planner; teleprompter; opt-in local calendar/import/export; real studio workflow integrations; multilingual templates | Pending |
| 11 | 40-42 | Nine widths and landscape, manual keyboard/zoom, axe/contrast/reduced motion, browser limits, real output/privacy checks, lab performance comparison; actual Android/screen-reader limits distinguished | Pending |
| 12 | 43-48 | Canonical routes/sitemap only for supplied production origin, preview noindex, ten journeys plus route/shortcut/offline/full regression; 28 before/after views; deployment to approved preview and final evidence/readiness reports | Pending |

## Completion evidence requirements

Additional owner audit against deployed `index-COYNg55F` is queued in `QA_FOLLOWUP_COYNG55F.md`. Finish ongoing development before investigating that list, then reproduce remaining cases during regression. The partial external round is not this branch's evidence.

Record real commands, commits, passed/failed/skipped/blocked counts, generated-file readback, visual review, browser/device limitations and privacy requests. Report lab performance separately from field Core Web Vitals. Five-person usability, physical mid-range Android, native-language review and real screen-reader sessions require actual access; absence is untested, never passed. The original report's external `ux/` evidence directory was not attached; do not invent access to its 156 source screenshots or original JSON. Recreate synthetic fixtures and retain the supplied embedded screenshots as the reference.

Source attachment remains outside the public repository. Evidence directory for this run: `/private/tmp/toolkit-premium-20261211`; durable final artifacts belong in the owner's workspace outputs. Preserve original files, route compatibility, local-only processing, opt-in storage, offline support, Buy Me a Coffee and X sponsorship links throughout.
