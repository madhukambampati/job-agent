# QA master plan

## Direct employer destinations

Run `npm run pages:build`, `npm run test:browser`, `npm run test:extension` and `npm run test:paired`. The direct smoke intercepts synthetic public pages and every employer request. Verify board escape, direct shortcut, destination selection, explicit posting dates, missing description gate, source credits, review, mobile CTA and Tracker. Check for private requests, guessed employment types, expired records and duplicate URLs across licensed sources. Exercise public capture on controlled pages, denial and expiry, stale packet and wrong tenant, matching return, editable evidence, manual fields and both attachments. Do not submit real applications.

## Mobile Apply and external postings

- In the controlled mobile review, keep the bottom Apply action visible from the score through the downloads at 320, 390, 600 and 1,366 pixels. Review first should focus the empty checkbox. Require a separate approval and an explicit open. A paused queue offers no way to open a posting or transfer a pack.
- Verify that an approved opening records the exact document version as Ready for review. Check Reopen posting on the return screen and in a pending Tracker review. Never infer a submission from navigation.
- Inspect outbound employer boards for fixed HTTPS links and absence of private search data. For pasted roles, try adding a URL after upload, changing the host, omitting the link and providing an invalid URL. Revoke approval after every change. Test a long posting URL through handoff, CSV, JSON restore, select and receipt. Verify browser traffic using intercepted navigation only.

## Round 3 regression

Run `npm run pages:build` then `node scripts/round-three-smoke.mjs` on a machine with the project Chromium browser. This test uses local intercepted listings and creates a synthetic wrapped PDF in memory. It checks automatic desktop description loading, country list expansion, small-screen wrapping, hourly schedule labels, approval gating, a clear board notice, the exported DOCX and the exact saved review in Tracker. Only a controlled navigation is allowed. Use the full website, extension and paired ZIP suites for release acceptance.

For an employer portal, only use a permitted test environment. An account wall, CAPTCHA or redirect never counts as a successful autofill or submission. Previously saved reviews must remain unchanged after an upgrade.

## Release checks

1. Verify multiple complete and partial source snapshots, quota/rate failures, regional classifications, stale metadata and duplicate jobs.
2. Exercise untrusted, scanned, malformed, encrypted and large documents, including multilingual export and multipage PDF rendering.
3. Test unpacked extension permissions on controlled mock portals for active-tab review, origin and document swapping, login and challenge controls, local queue retries and unverified outcomes.
4. Inspect network requests with unique synthetic career markers in every workflow. Confirm only deliberately selected contact fields reach the authorized form and that no real applications are submitted in testing.
5. Run keyboard, screen reader, contrast, high zoom, narrow viewport and performance checks. Cover Chrome, Edge, Firefox, Safari, Android browsers and iOS Safari. Validate only the supported extension browser separately.
6. Validate production CSP, sitemap, canonicals, cache headers, quota pause, restoration and stable artifact sizes using an approved staging target.

## December review regressions

- Use a controlled Canadian feed with SDET contracts, one full-time QA automation title, mixed offers and a contract tagged as full-time. Verify Explore, Back, Clear search, Clear filters, dates, job details and queue transfer. Check for contract testing duties that describe a skill only.
- Replay equivalent board postings and conflicting salary currencies locally. Require matching employer, title, location and description before deduplication. Verify scalar pay, entity decoding and held-provider refreshes.
- Use synthetic applicant text for a role requiring 10 years and ISTQB Advanced. An 8-year resume without the credential must surface both gaps with no credit for either. Recompute the weighted fraction and check the sparse-description ceiling. Verify single-column previews, edited diffs, signature, reapproval, extraction, approved DOCX contents, tracked 0% and protection of existing records.
- Test local ranking with model stubs for opt-in, unsupported devices, malformed output, cancellation and prompt injection. A live installed model still requires device testing.
- Install the extracted ZIP in isolated Chromium. Ensure the approved packet is invisible, the expiry and role are visible, permission can be revoked, edits cancel sharing and the popup requires a second approval. Only use controlled employer fixtures.

## Application acceptance

- Run `npm run pages:build` then `npm run test:browser`, `npm run test:extension` and `npm run test:paired`. Use synthetic files only. Check that every portal fixture reports supported fields and manual fields separately.
- Check original-line navigation and edited text, PDF and DOCX extraction, answer-bank opt-in, excluded eligibility questions, exact posting identity, false receipts, restored JSON and a 0% match. Check stale and unverified submissions stay blocked.
- Simulate an hour, an offline source and an interview. Check that the third fetch attempt is the last, previous packs remain readable, no employer step repeats and alerts contain counts only. Clear the site from another tab with an open draft and editor.
- Before enabling a board or live automation, verify terms, written approval, the application path, upload behavior, rate limits and job-bound confirmation on an authorized test tenant. Never use an actual job as a test application.
