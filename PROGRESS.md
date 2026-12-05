# Progress

## Current phase

Implementation has reached static production preparation (Phase 12). Earlier phase acceptance gaps are tracked in [ROADMAP.md](ROADMAP.md). Production release remains pending owner approval and acceptance checks.

## Completed functionality

- Audited existing main and the remote multi-tenant branch. Preserved baseline commit `0da096f` as `backup/pre-careerkit` and created `careerkit/migration`.
- Built a static account-free local-first site, scheduled public data scripts, and an independent unpacked Chromium extension.
- Verified a real snapshot of 115 listings from Remotive (15) and Remote OK (100). Dynamic country pages, on-demand regional search indexes, local filters, saved and recently viewed jobs, sponsorship rules, timestamps, and job/profile file handoffs are implemented.
- Added local resume imports, editing, print/PDF, DOCX and text exports, versioning, comparisons, estimated matching, application templates, career profile, tracker, interview practice, optional browser-managed feedback, and salary tools using England's published 2026–27 tax rates.
- Added extension permission and origin checks, prefill review, local queue controls, session limits, approved resume selection, and user-confirmed outcome handling.

## Actual test results

- Original Job Agent tests from the pre-migration checkout: 52 passed, 9 failed, 6 skipped. The old suite reported missing Playwright browser binaries and the old application submission end-to-end paths did not pass.
- CareerKit: 13 unit/pipeline checks and TypeScript passed. Production build passed.
- Focused Chromium smoke passed for jobs, local save, mobile width, resume analysis, PDF and DOCX imports, tracker persistence, salary estimate, country dropdown mapping on a controlled form, compact-index search beyond page one, local profile persistence, and synthetic network markers.
- Actual unpacked Chromium extension smoke passed for local profile, exact-origin controls, pause/resume, skip/requeue, storage persistence, controlled review, session limits, approved resume download, unverified outcome export and unauthorized scan blocking.
- npm audit initially flagged a high-severity PDF.js advisory. Upgraded to the patched PDF.js release line and verified zero vulnerabilities in the full audit at the time of the check.

## Pending tasks and defects

Portal-specific autofill and submission adapters, automated employer confirmation, wider source coverage, advanced resume editing, richer tracker data and cross-browser sign-off remain incomplete. The checked-in refresh contains no positive or conditional sponsorship matches. Built-in AI was checked at its adapter boundary. A live installed model was unavailable for real quality validation. Full acceptance testing remains pending.

## Architecture decisions and blockers

The existing repository's history is preserved. Its GitHub connector reported public visibility. CareerKit ships as static files without employer submission services, paid APIs, authentication, cloud data stores or billing. Employer rights and end-to-end validation gate portal support. Employer automation permission, the production origin, business contact and release approval remain external dependencies. Full plan and constraints are in [ARCHITECTURE.md](ARCHITECTURE.md) and [COST_CONTROL.md](COST_CONTROL.md).

## Next implementation task

Validate employer adapters on authorized controlled portals and complete the acceptance matrix. Promote a successful feed to an approved static release only after validation.

## Polar QA follow-up

The December 4 Polar run reported 33 passed, 5 failed, 11 blocked, and 1 not run. Follow-up corrected source encoding without changing the snapshot timestamp, mobile tracker layout, backup URL validation, draft punctuation, pay conversion feedback, and resume import and version UX. The tracker consumes the job handoff once and has duplicate regression coverage through its validation paths. The reported search term `pAyThOn` is misspelled. The regression test confirms that `pYtHoN` matches case-insensitively. Fifteen automated checks, TypeScript, the build and focused Chromium checks passed. Polar's extension and production-header constraints still apply to its own environment.

## Polar regression follow-up

Polar confirmed nine earlier fixes, withdrew the search report, and found remaining encoding, local storage recovery, accessibility, and presentation issues. CareerKit now filters malformed stored entries without clearing the original storage on read. The skip link moves keyboard focus to main content, navigation targets are larger, and the board stacks on narrow screens. Job excerpts are labeled, the remaining sponsorship encoding artifact is corrected, and the static build includes a favicon and branded 404 page. Hosting configuration revalidates HTML and caches versioned assets. Canonical URLs and the sitemap still require a configured production origin. Sixteen automated checks, TypeScript, the static build, and Chromium smoke passed, including storage recovery, keyboard skip navigation, and PDF import under the preview CSP. Production-host header, physical-device, and Polar extension checks remain open.

Polar's round-two retest confirmed the earlier storage, accessibility, encoding, and mobile fixes. Its remaining excerpt defect came from older descriptions that had already been truncated before encoding repair shortened them. Restored the truncation flag from the original snapshot. Tracker restore now identifies the invalid record and field when possible. Chromium verified the Applied Scientist excerpt and a hand-built HTTPS backup containing an empty score. TypeScript, all 16 automated checks, and the static build passed. The production host's 404 routing remains unverified.

Polar round three confirmed the excerpt fix and found no release blockers in the scenarios exercised. Added the Freelance filter, resume heading guidance, four-digit tracker date validation, and larger or higher-contrast controls. The packaged loopback preview now serves the branded page with HTTP 404 for unknown URLs and disables HTTP caching. Verified those responses directly, and Chromium exercised both freelance listings and invalid imported dates. TypeScript, 16 automated tests, and the static build passed. A hand-built HTTPS backup with a blank score passed in prior Chromium testing. Polar did not supply the rejected file, so its generic failure remains unconfirmed. Production host behavior remains outside local QA.

Follow-up on the port 3003 review styled the HTTP 404, enlarged the homepage writing-tools link, limited tracker dates to 1900–2100, and accepted blank, null, or numeric match scores in tracker backups. The packaged preview now sends the global security policy from the build. Chromium verified those responses and printed a 105-line resume to a multi-page PDF, then reimported it and checked the final line and absence of editor controls. The same run covered DOCX, resume version persistence, profile backup and restore, salary, interview and writing tools, country pages, the freelance filter, and recovery after blocking the search index. TypeScript, the build and 16 automated tests passed. The native print dialog and live production-host headers remain unverified.
