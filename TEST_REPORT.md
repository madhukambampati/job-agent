# CareerKit 0.6.1 test report

## December 15, 2026 · Employer intake

**Decision — supervised public use only.** The production registry is empty. All automatic sends below used intercepted Chromium fixtures or synthetic Node responses. No employer account or actual job application was used. Type checking and the static build passed. The previous build passed 245 Node tests. This build passed **261 Node tests** with 16 new cases. All 22 Chromium scripts passed across local runs. Run the website and paired suites sequentially because both use port 4173. A parallel attempt timed out on the browser download. It passed when run in isolation.

| ID | Preconditions and action | Expected and observed | Status | Evidence |
|---|---|---|---|---|
| E01 | Run the registry and HTTP tests on synthetic employer responses | Reject arbitrary URL, expired grants, malformed data, unknown fields, wrong receipt, redirects, duplicate JSON keys and reused attempts. Both DOCX files sent only after valid preflight | Pass | [8 tests](scripts/employer.test.mjs) |
| E02 | Review a test job and prepare an approved download | Strict employer and job binding, minimum contact fields, dry-run denial, preserved review identity | Pass | [3 tests](scripts/partner-export.test.mjs) |
| E03 | Replay stale authorization, caps, review locks and history | Daily, company, session, cooldown, verification, resume and duplicate guards hold. Invalid confirmation references fail closed | Pass | [5 tests](scripts/delivery.test.mjs) |
| E04 | Install the shipped ZIP on an isolated Chromium profile | No permitted destinations, no active sender, manual fallback and no HTTP or WebSocket traffic | Pass | [ZIP check](scripts/dispatch-smoke.mjs) |
| E05 | Install test-only registry. Select three synthetic jobs, cancel, authorize and intercept one verification, one receipt and one conflicting receipt | No requests before authorization. Two attempts persisted before POST. Only the exact receipt confirmed. The third job required manual handling | Pass | [Batch workflow](scripts/dispatch-smoke.mjs) |
| E06 | Restart Chromium with the same local profile, change record IDs, pause and stop pending requests, erase in another tab | Both outcomes and caps survived restart. Duplicates and late POSTs blocked. Erasure did not resurrect a record | Pass | [Recovery](scripts/dispatch-smoke.mjs) |
| E07 | Export the website review and import the same file into the installed ZIP. Reconcile the extension’s exported outcome in Tracker | One eligible preflight and one POST. Both documents verified. A mismatched review ID was rejected. A matching receipt produced Applied with the correct reference | Pass | [Full journey](scripts/partner-export-smoke.mjs) |
| E08 | Check real employer authorization, staging intake and independent acceptance evidence | No approved endpoint or written permission supplied. No real traffic attempted | Blocked | [Pilot checklist](EMPLOYER_PILOT.md) |

Run `npm run pages:build`, then `npm run test:submission` with Chromium installed. The full CI workflow also exercises Jobs, Tracker, document generation, privacy, manual handoff, extension recovery and the paired application flow.

## Archived 0.6.0 test report

## December 15, 2026 · Supervised release

**Recommendation** — release the local website and supervised desktop assistance. Keep unattended application submission disabled. No employer tenant was contacted, no real application submitted and no real candidate data was used. See [known limitations](KNOWN_LIMITATIONS.md) and the [portal matrix](PORTAL_COMPATIBILITY.md).

### Evidence

| Check | Precondition and action | Expected and observed | Status |
|---|---|---|---|
| BASE | Extract production commit de9891e and run npm run pages:build with Node 24 | Original build and 196 checks succeeded | Pass |
| BUILD | Run npm run pages:build with the updated source | TypeScript, 245 tests, website, extension ZIP verification, 342 local files, largest 1,271,915 bytes | Pass |
| U001–U245 | Run npm test, then rerun with per-test events captured | 245 passed twice, no skipped or cancelled cases. Assertions, local fixtures and edge cases live in scripts/*.test.mjs | Pass |
| B01–B14 | Static local build, Chromium and mock data. Run npm run test:browser | All 14 website scripts passed individually on the same build, including the 11 workspace destinations, job filters, profiles, document exports, interview, consent, queue, mobile, data management and Tracker | Pass |
| B15–B18 | Chromium with unpacked extension, controlled single and multi-step forms. Run npm run test:extension | All four scripts passed. 94 of 94 supported mappings across six fixtures and five protected manual fields per portal. Interruption and manual recheck preserved consent and prevented write replay | Pass |
| B19–B20 | Unzip the paired build and run npm run test:paired on 127.0.0.1 port 4173 | Both scripts passed, including delayed Tracker loading, a matching signed-off record, explicit one-job read, reviewed contacts and two DOCX uploads on Lever, Greenhouse and Ashby fixtures | Pass |
| SOURCE | Replay two public Remote OK responses and the licensed direct-job snapshot | 100 rows per Remote OK response validated after a host-case fix. Both Canadian Veeva test titles have no source evidence of hours or remote status. Strict filters omit them. Unconfirmed terms require opt-in | Pass |
| PRIV | Intercept browser requests, use synthetic markers, check storage, cookies and origins, clear and restore | No unauthorized requests or data disclosure observed in tested flows. Reviewed websites may read values as soon as they are filled | Pass |
| LIVE | Check 3cafbeb on the existing Worker, retrieve the ZIP, validate published assets, render the workspace and intercept employer hosts | 14 HTML routes and sitemap returned 200, unknown path returned 404. CSP, referrer policy and ZIP integrity passed. 11 views rendered at 1440, 390 and 320 CSS pixels. Three controlled portal handoffs passed using deployed assets | Pass |
| PROFILE | Rebuild after the CI failure, repeat profile creation, save, switch and restore with synthetic data | Four runs on two Chromium builds passed with explicit focus and storage checks | Pass |
| M01–M06 | Authorized tenants, physical browser fleet, assistive technology, OS delivery, real local model, next provider collection | External acceptance still outstanding. No inference from browser fixtures to live employers | Blocked |

A per-case CSV in the release bundle records ID, preconditions, steps, expected and actual results, source evidence, status, severity and resolution. Each Node test uses the file and line of its declaration. Each Chromium scenario references its executable test script. Durations are measurements of this run, not performance guarantees.

### Regression findings and fixes

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| D01 | High | Mixed-case Remote OK authority caused a full provider response to be rejected | Compare canonical URLs while preserving host and path restrictions. Replay passed. Live collection pending. |
| D02 | High | Unknown hours or work arrangements could be mistaken for a failed search | Preserve strict values and offer a separately labeled option for unknowns. Conflicting contract and onsite fixtures stayed excluded. |
| D03 | Medium | Switching to queue would discard a session-only resume | Preserve the page and its in-memory selection. Verify no browser-storage copy. |
| D04 | Medium | Mobile detail hid access to the bookmark action | Save is now directly available from the detail. Regression passed. |
| D05 | Medium | Loading-state change interrupted the delayed Tracker test | Restore the dedicated loading marker and verify acknowledgement only after Tracker has mounted. |
| D06 | Medium | A one-time code prompt limited to an input label could be missed | Extend manual-intervention detection and verify a label-only challenge. |
| D07 | Low | Test locators assumed that a background listing stayed visible on mobile or that a wrapped select exposed plain label text | Check the selected detail and use accessible control names. |
| D08 | Medium | CI run 49520693039 read an empty profile immediately after confirmation. Deferred editor focus and asynchronous confirmation handling could race with input and storage checks | Focus synchronously when opening a new editor. Wait for the result of each destructive or profile-switching transaction before checking persistence. Local regression passed. |

### Release limits

The tests used Chromium, viewport emulation and local fixture pages. They did not exhaust every employer DOM, screen reader, operating system, input combination, network failure or full browser-device matrix. No external submissions, third-party AI, production credentials or user data were used. Desktop notifications were stubbed or denied in tests. The release notes distinguish public deployment verification from these local tests.
