# AspirantsForYou feature matrix

## 0.6.43 · Local candidate

| Area | Verified in synthetic tests | Still blocked |
| --- | --- | --- |
| Lever host | Processing disclosure, approved upload contract, stop and duplicate gates, ledger upgrade and bounded receipt recovery | Employer-controlled tenant, authorizations and independent provider receipt comparison |
| Outlook | Callback expiry, scoped selection, timeout handling and repeat import preserving application links | Entra setup, tenant consent and controlled mailbox exercise |
| Automatic work | Offline examples and private queue cancellation checks | No public scheduler or unattended authorization. A real approved per-job send remains separate from practice |

[Independent pilot checklist](PILOT_CHECKLIST.md) · [Auto Apply gaps](AUTO_APPLY_GAPS.md)

## 0.6.42 · Local candidate

| Area | Locally exercised | Still excluded |
| --- | --- | --- |
| Auto Apply | [Interactive simulation](AUTO_APPLY_SIMULATION.md), saved plans, rules, sample clock, drafts, mock receipts, history and Inbox | Live jobs, real data, durable schedule and unattended sending |
| Lever adapter | Revocation during intake, final dispatch claim, receipt recovery and duplicate guard using stubs | Public intake, ordinary Lever pages and real delivery |
| Outlook | Consent reset, header and selected MIME deadlines, failure isolation with stubs | Entra grant, mailbox read and background sync |

## 0.6.39 · One job with explicit approval

| Area | Local evidence and availability |
| --- | --- |
| Employer review and submission | Synthetic employer only. The website requires reviewed documents, current job and answers, active approval, limits and one deliberate Send action. Zero approved public recipients. |
| Employer-hosted Lever | Local adapter and paused pilot harness tested with fake API responses and real temporary SQLite. Name, email and optional phone only. Resume DOCX and letter text. Requires employer control of the destination and provider access. |
| Recovery | One pending record before dispatch. A later authenticated lookup can reconcile a committed receipt. Only the exact approved attempt can become Applied. The loss of the upstream response requires independent verification. |
| Unsupported jobs | Manual posting and original reviewed downloads when available. An existing assisted extension flow does not establish a send. Private Greenhouse and Ashby access stays owner-only. |
| Mail | Local .eml import. Outlook consent, read, sanitization, selection and linking tested against stubs. No live grant. [Gmail assessment](GMAIL_SCOPE.md) only. |
| Operations | Offline release checks, aggregate employer ledger counters, operator stop and documented rollback. No hosted monitor, provider test or deployment. |

## 0.6.38 · Local validation

| Flow | Verified locally | External gate |
| --- | --- | --- |
| Applicant review and send | Original or evidence-based drafts, required fields, one final consent, controlled employer acceptance and matching Tracker receipt | Public grants empty. Permission to publish alone cannot enable Send |
| Lever employer intake | Current posting and form checks, resume and converted cover letter, duplicate guard, optional receipt lookup and interrupted response handling with stubs | Participating employer, eligible Lever account and posting, protected host, retention controls, sandbox |
| Tracker recovery | Reload, employer process restart, different attempt refused, committed ID recovered without a second provider submission | Requires same-tab proof, unchanged pending review and live grant |
| Greenhouse and Ashby | Existing private owner route with simulated forms | Owner account and deployed service unverified. No public access added |
| Other ATS links | Manual completion with prepared materials | No authorization to submit through ordinary portal links |
| Outlook | Single delegated session, header picker and selected message retrieval against intercepted fixtures | Entra SPA, delegated consent and provider verification required |
| Inbox | Local email categorization, reviewed link, deduplication and lookup | No application status changes from email. Auto Apply deferred |

See [validation prerequisites](INTEGRATION_VALIDATION.md).

## 0.6.36 · Local candidate

| Capability | What ran | Availability |
| --- | --- | --- |
| One approved website submission | Synthetic Jobs selection, reviewed files, requested fields, missing answer, explicit send, response validation and Tracker | Mock employer only. No participating public employer. |
| Changed requirements and connection loss | Stop before submission or preserve an unverified attempt after dispatch | Controlled browser tests only. |
| Owner Greenhouse and Ashby confirmation | Posting-specific acknowledgment and result time returned to Tracker | Simulated only. Nonstandard wording can remain unverified. |
| Import and link mail | Local message preview, label, search, application link, export, restore and removal | Local build only. No connected mailbox, sending or automated status changes. |
| Account creation, sign-in, human verification | Stop at employer requirements | Applicant handles these on the employer site. |
| Paid discovery and volume plans | Public catalog and operating cost review | Planning only. No paid use or billing. |

## 0.6.35 · Production applicant path

| Job and access | Evidence from controlled tests | Remaining step |
| --- | --- | --- |
| Public Greenhouse, Lever and Ashby with paired Chromium | Read one approved posting, generate documents, select and fill fields and files, handle a matching same-page test receipt | Applicant reviews and submits at the employer. Check live tenant compatibility and permission separately. |
| Public manual including Pinpoint | Copy details, download documents, open blank form, save a local review and self-report the result | Applicant fills and submits. No automated receipt capture. |
| Workday, SmartRecruiters, iCIMS | Recognized posting links and isolated offline adapter tests | Real application forms are manual. |
| Owner Greenhouse and Ashby | Existing approved cloud attempt, challenges and ambiguous outcomes simulated | Real owner authentication and employer receipt remain unverified. |
| Job board or unknown destination | Public listing or local documents | No employer delivery through that link. |

See [portal compatibility](PORTAL_COMPATIBILITY.md) and [test results](TEST_REPORT.md).

## 0.6.31 · Direct application actions

| Path | Support | Boundary |
| --- | --- | --- |
| Paired owner, eligible Greenhouse and Ashby | One tap with approved file and answers, tested on controlled forms | Real outcome awaits owner confirmation. Missing facts can require input. |
| Public ATS link | Open form or posting directly from Jobs, Saved or the Apply shortlist | User submits on the employer site. No private login for manual links. |
| Pinpoint | Manual form or posting only | Independently checked Vena link has limited freshness. No scheduled collection, extension adapter or automatic submission. |
| Job board | Named publisher link with source attribution | No application delivery by opening the link. No Himalayas URL substitution. |
| Document review and Tracker | Optional local save, next action and reviewed downloads | No status promotion from saving, downloading or visiting an external page. |

## 0.6.30 · Personal browser setup

| Capability | State | Evidence or limitation |
| --- | --- | --- |
| Owner verification without a file or code entry | Implemented and verified with a mock provider | Requires approval, dedicated OAuth app, Worker configuration and browser validation before live use |
| One Profile upload and explicit permission to submit from Jobs | Verified in local Chromium | Requires first and last name, email, phone and the approved original PDF or DOCX under 1 MB |
| Direct Greenhouse and Ashby forms | Synthetic verification only | A missing required answer pauses the application. Employer blocks and verification can require manual completion |
| Protection against changing profiles or resume versions | Verified locally | Applies to Profile-bound approvals. Legacy standalone settings stay independent |
| Public users, scheduled Auto-apply, Lever and Workday | Existing model retained | No mandatory sign-in, new scheduled behavior or new automatic portals |

## 0.6.29 · Apply directly from Jobs

| Capability | State | Evidence or limitation |
| --- | --- | --- |
| Owner invitation and first setup | Verified locally | No credential field. Opening the link or saving a resume cannot submit a job. Each browser needs owner approval once. |
| Greenhouse and Ashby 1-tap Apply | Verified on controlled forms | Uses the approved file and answers. No extension, local pack or scheduled Auto-apply is needed. Extra employer requirements can stop the flow. |
| Tracker on return | Verified locally | Opening Tracker reads private results without posting local history. Unknown outcomes stay unverified. |
| Cloudflare submission accepted by a real employer | Unverified | The tests never contact an employer. The owner controls any real submission. |

## 0.6.7 · Distinct Apply entry points

| Capability | State | Evidence or limitation |
| --- | --- | --- |
| Direct employer pages, four portal filters, All sources fallback | Implemented and verified locally | Country and worldwide pagination, strict filters and recovery tested |
| Website Apply, editable contact fields, role drafts, DOCX and job-based scoring | Implemented and verified locally | No score until a description is supplied. Greenhouse questions are optional |
| Employer form without the extension | Implemented and verified in a controlled browser | Active queue, separate publication, intake and form grants, user-approved transfer, native final review |
| Extension Apply from outside AspirantsForYou | Implemented and verified in controlled Chromium | Recognized Greenhouse, Lever and Ashby routes. Existing documents or local draft creation, supported inputs, files and review |
| Live employer compatibility | Awaiting external authorization and validation | No employer has enabled the new website protocol |
| Workday, iCIMS, SmartRecruiters | Partial | Direct links where available. Controlled tests only for filling. Real forms require manual completion |
| Arbitrary site autofill, LinkedIn Easy Apply, silent submission | Not implemented | No unrestricted permissions, credentials or third-party submission agent |

## 0.6.6 · Employer pilot

| Scope | Evidence and release status |
| --- | --- |
| Full job publication and withdrawal | Verified on synthetic snapshots. Zero employer grants are bundled. |
| Dedicated employer job → local queue → paired Chrome review | Verified with an isolated browser and a synthetic origin. Only the exact site, authorized company, job, URL, full description and active approval qualify. |
| Approved batch, employer receipt and local Tracker | Controlled integration only. Each batch requires new extension consent. Tracker import remains deliberate. An unchanged review can recover the same file after interruption. |
| Lever page reader | Verified on controlled layouts. Live employer variations await permission and validation. |
| Real applicant delivery on any portal | Blocked by missing authorization and independent sandbox proof. The six named portals remain supervised. |
| Continuous submission or operation while off | Not implemented. No cloud worker contains applicant information. |

This snapshot covers the local build. **The applicant reviews the documents, authorizes any autofill and submits on the employer’s site.** No real application was submitted in testing. See the release report for deployment status and checks.

“Implemented and verified” means the listed behavior passed local automated checks. Browser checks use Chromium, synthetic applicants and controlled portal fixtures. Each row describes the boundary of that evidence.

## 0.6.5 · December 15 audit

Tests cover synthetic applicants, permitted public data and intercepted employer forms. The [portal matrix](PORTAL_COMPATIBILITY.md) describes the independent live-site boundary.

| Audit reference | What changed | Status and remaining constraint |
| --- | --- | --- |
| P0.1 Descriptions | Retain a qualifying complete record across duplicates. Individual Greenhouse lookup from the queue. Public text can be returned to the requesting sheet by the paired browser extension. | Partially supported. Missing redistribution rights and browser restrictions prevent universal automatic import. |
| P0.2 Resume reuse | Save a named default from Jobs, One job, the queue or Profile. Follow it across pages or pin another version. Seed a fresh queue from explicit role and location preferences. | Implemented and verified. Saving is opt-in. |
| P0.3 Short resume | Reorder supported phrases from a single paragraph and target the summary and letter to evidenced terms. Review the original and the changes. | Implemented and verified on synthetic inputs. Deterministic edits only. No remote LLM or guarantee of an edit. |
| P0.4 Queue and scoring | Same estimate on current index and full criteria. One queue and resume across modes. Explicit filter replacement, active tab detection and recovery, separate actionable list for jobs missing descriptions. | Implemented and verified. The live QA snapshot had zero scorable direct openings. No synthetic replacements. |
| P1.1 Autofill | Approve the exact packet and included answers. Guarded handoff, field review, confirmation, deterministic practice form. | Partially supported. Unpacked desktop Chrome installation. Store distribution requires owner action. Unattended delivery blocked by external dependencies. |
| P1.2 Health and relevance | Preserve successful feeds. Small malformed provider subsets isolated. Dates stay unconfirmed when absent. Software QA excludes tested factory, supplier, equipment and marketing cases. | Implemented and verified on snapshots and failure fixtures. Provider uptime and freshness remain variable. |
| P2.1 Scheduling and shortcuts | Web Worker ranking, optional background checks, /matches/ and /applications/ redirects. | Implemented and verified for an open browser tab. No remote checks during sleep. |
| UX.1 Navigation | Nine desktop destinations. Find Jobs has Matches. Autopilot has One job and Review queue. | Implemented and verified. Earlier URLs still resolve. |
| UX.2 Four steps | Match, Drafts, Preview and the applicable final action. Existing and omitted answers are visible before approval. | Partially supported. The live employer form can ask additional questions. No unsupported Submit button. |
| UX.3 Resume controls | Drop area, selection name, saved timestamp when available, swap, reset and save controls. | Implemented and verified. Old records without timestamps stay undated. |
| UX.4 Search layout | One expandable health indicator, result count with pagination, full role label at narrow widths. | Implemented and verified in Chromium. |
| UX.5 Empty results | Up to five closest scored misses with terms to check. Show pending descriptions and exclusions independently. | Implemented and verified. Entries without evidence have no score. |
| UX.6 Connection | Status and Test autofill in the paired desktop header. Installation and checksum in Help. Other desktop routes link to the connection check. | Implemented and verified for ZIP 0.6.5. No global content script or mobile extension. |

**Awaiting verification** covers individual live portal layouts, native devices and screen readers. **Not implemented** includes credential or inbox access, collecting restricted descriptions, unattended browser clicks and an always-on cloud service.

## 0.6.4 · Direct ATS acceptance

The [portal matrix](PORTAL_COMPATIBILITY.md) distinguishes recognizable links, controlled tests and live tenant support. This section supersedes earlier board handoff descriptions.

| Capability | Status | Boundary |
| --- | --- | --- |
| ATS routing and queue exclusion | Implemented and verified | Six URL families. Both feed validation and handoff recheck identity. An external source can only provide attribution and local draft preparation. |
| Coverage of all six portals in a live region | Partially supported | Depends on authorized feeds. No source is required to carry a particular employer, portal, posting date or description. |
| Match, comparison, letter and review | Implemented and verified | Evidence and editable local drafts, approval reset, truthful scores, PDF and DOCX exports. Synthetic cases only. |
| Greenhouse, Lever and Ashby pairing | Implemented and verified on controlled forms | Permission, exact tailored DOCX files, contact and known answers, review overlay, trusted applicant submission, matched receipt and Tracker update. |
| Live tenant behavior | Implemented but awaiting verification | Manual handoff remains available. No production tenant certification or automation permission is implied. |
| Workday, SmartRecruiters and iCIMS | Partially supported | Public posting checks and document preparation. Form mapping, attachments and interruptions tested only on offline fixtures. Live completion is manual. |
| Workday account creation, login and reading email codes | Not implemented | Use the employer UI and the browser password manager. Enter the code directly. No inbox access or secret retention. |
| Autopilot checks | Implemented and verified | Opt-in local scheduling, 70% starting minimum, five daily slots by default, company and interview controls, pause, stop, draft queue and review. |
| Retries and evidence | Implemented and verified | Initial attempt and at most three fresh no-write retries. Partial writes and uncertain outcomes remain guarded. Matched updates require user action. |
| Unattended submission | Blocked by external dependencies | No written approval or validated intake in the public registry. The extension never presses an employer Submit button. |
| Live visual, device and accessibility coverage | Partially supported | Chromium desktop, touch emulation and keyboard checks. Physical Safari, mobile browsers and screen-reader validation remain open. |

## 0.6.3 retest

| Capability | Status | Evidence or constraint |
| --- | --- | --- |
| Public Greenhouse description | Partially supported | Explicit one-job lookup on current supported listings, verified under a controlled API with a throttled response and successful retry. Provider access, custom career domains and live posting coverage remain unverified. |
| Best resume match | Implemented and verified | Regional ranking with weighted scores and optional date order. Multi-page mobile QA fixture includes a newer, weaker marketing role and an unscored direct link. |
| QA terms and tailoring | Implemented and verified | Shared testing nouns, context-specific skills and human review of raw requirements. |
| Below-minimum preview | Implemented and verified | A 68% synthetic job against a 70% minimum. Explicit dry run, regular minimum retained, no draft transfer or persisted queue entry. |
| Autopilot load recovery | Implemented and verified | Controlled slow and aborted JavaScript fetches with wait, navigation and reload paths. |
| Unattended employer delivery | Blocked by external dependencies | No authorized live employer endpoint. Preparing documents never authorizes submission. |

## 0.6.2 retest

| Capability | Status | Evidence or constraint |
| --- | --- | --- |
| Keep a review open | Implemented and verified | The selected outcome writes an applicant event. It preserves the approved pack without setting an application date or receipt. |
| Evidence and scoring | Implemented and verified | The selected description and initial review use the same estimate. Round 5 extends that estimate to the full list. Separate evidence rules cover scoped experience, technical leadership, distributed systems and overlapping alternatives. |
| Resume and letter drafting | Partially supported | Tested edits use bounded equivalents with evidence. Free-form writing and unrelated occupations can require manual improvement. |
| Document import and export | Implemented and verified | Warnings, reviewed visible contact fields, detached bullet handling, template confirmation and selectable synthetic PDF round trips. Exact layout for a particular applicant is unverified. |
| Ranking and filtering | Implemented and verified | Fresh descriptions, optional age exclusions, visible alternate requisitions and neutral unknown sponsorship. |
| Mobile and search metadata | Implemented and verified | Mobile Chromium checks. The worldwide listing page is indexable when populated. Search engine inclusion and real device behavior are unverified. |
| Real automatic submission | Blocked by external dependencies | Registry empty. Employer permission and a validated integration are required. |

## Workspace and discovery

| Capability | Status | Scope and limits |
| --- | --- | --- |
| [Workspace](web/workspace.tsx) | Implemented and verified | Eleven routes, collapsible navigation, keyboard controls, mobile menu, light and dark modes. No account or payment required. |
| [Dashboard](web/dashboard.tsx) | Implemented and verified | Local activity, seven-day history, reviews, failures, verification, interviews, offers, queue limits, profile completeness and skills to review. Response and interview rates are estimates from Tracker entries. |
| [Worldwide search](web/main.tsx) | Implemented and verified | Worldwide covers participating feeds. Country pages, other countries, city and region, role presets, title, keywords, skills, company, exclusions, 24 hours, 3, 7 or 30 days and custom start date. Unknown posting dates cannot establish recency. |
| [Detailed filters](web/discovery-fields.tsx) | Implemented and verified | Workplace, hours, contract type, experience, industry, salary, currency, pay period, language, employer size and stage, posting destination and relocation. Users can include unconfirmed arrangements. Coverage varies by source. |
| Sponsorship | Implemented and verified | Available, conditional, unavailable and unknown, with [supporting language](SPONSORSHIP_CLASSIFICATION.md) where permitted. Permit, LMIA and relocation references alone cannot establish eligibility. |
| My Matches and job actions | Implemented and verified | Local skill overlap, configurable strong-match threshold, saved searches, saved and recent jobs, skip, compare and add to Autopilot. Skill overlap uses indexed skills. Detailed matching uses the job description. |
| [Public feeds](scripts/sources.mjs) | Implemented and verified | Ten registered sources. Regional indexes, paginated details, URL checks, deduplication, expiry checks, last refresh, failure reporting and retention of previous valid data. |
| Real-time coverage | Partially supported | The [refresh workflow](.github/workflows/job-refresh.yml) requests a check every two hours. Provider delays, cooldowns, failures and quota limits can leave gaps. Agency and stale-listing filters are heuristics. |
| Direct board collection | Blocked by external dependencies | Greenhouse, Lever and Ashby adapters have fixture tests. Enabling a board requires documented collection and redistribution rights. A link to a portal confers no such rights. See [job sources](JOB_SOURCES.md). |

## Candidate data and preparation

| Capability | Status | Scope and limits |
| --- | --- | --- |
| [Profiles](web/profile.tsx) | Implemented and verified | Up to 20 local profiles with contact links, education, work history, certifications, skills, languages, role and location preferences, pay, availability, relocation, authorization, sponsorship and reviewed answers. Explicit activation, import preview, export and deletion. |
| Resume reuse | Implemented and verified | PDF, DOCX, text or paste. Review contact suggestions, save versions and choose a default. Users decide what to retain. Image-only PDFs need text supplied separately. |
| [Estimated resume-to-job match score](SCORING_METHODOLOGY.md) | Implemented and verified | Required and preferred items, supporting text, related skills and unverified requirements. Recalculate after edits. The estimate cannot predict an employer’s ATS result. |
| [Resume Studio](web/studio.tsx) | Implemented and verified | Reorder sections and relevant bullets, compare drafts, inspect changes against source lines, edit and review. Three single-column templates with PDF and DOCX export. Complex layouts and glyph coverage have limits. |
| [Cover letters](web/lib/application.mjs) | Implemented and verified | Editable drafts use the role, company and supplied examples. Tone, length and signature depend on available evidence. Sparse resumes may yield shorter letters and fewer examples. |
| Optional [local AI](web/lib/local-rank.mjs) | Implemented but awaiting verification | An installed browser model may rank two existing examples. Tests use a substitute model. Device compatibility and ranking quality need real-device checks. Standard drafting works independently. |
| [Interview preparation](web/interview.tsx) | Implemented and verified | Role, experience level and job prompts, STAR practice, timed mock sessions, review, checklist and follow-up drafts. Sending messages stays with the applicant. |

## Application modes and interruptions

| Capability | Status | Scope and limits |
| --- | --- | --- |
| Manual | Implemented and verified | Choose a job or enter a description, prepare and review documents, download them, open the posting and track progress locally. |
| Copilot | Implemented and verified | Pair the unpacked desktop Chrome extension with the site. Transfer reviewed data, approve the current tab and selected fields, inspect proposed answers and attach approved DOCX files where supported. |
| [Local Autopilot](web/auto-apply.tsx) | Implemented and verified | Filter and rank jobs for the queue, preview a dry run, apply daily, session and employer limits, check duplicates, pause, resume, skip, remove or clear. Restored queues pause for review. Unsaved resumes must be supplied again. |
| [Scheduled matching](web/lib/watch.mjs) | Partially supported | Opt-in hourly checks within the selected time zone and hours need a visible, online tab. Each scan reads a limited number of public feed pages. Read retries never retry submissions. |
| [Portal support](PORTAL_COMPATIBILITY.md) | Partially supported | Controlled Greenhouse, Lever and Ashby layouts cover common inputs, choices, approved answers and uploads. Workday, SmartRecruiters and iCIMS have offline test contracts only. Unsupported forms require manual completion. |
| Live employer validation | Blocked by external dependencies | Employer permission and authorized test environments are required to validate actual forms, multi-step behavior, upload acceptance and confirmation receipts. |
| [Human verification](extension/verification.mjs) | Implemented and verified | Recognized login, MFA and CAPTCHA interruptions pause the affected job. A badge and review list let the applicant return and recheck after resolving the issue. Other jobs can continue. |
| Approved employer batch delivery | Implemented and verified | Controlled end-to-end Chromium test with an isolated employer fixture. Explicit batch approval, individual preflight, two DOCX files, receipt references and local Tracker update. |
| Live unattended submission | Blocked by external dependencies | No real employer has provided the required approval and validated endpoint. The shipped ZIP blocks all employer network calls. See [acceptance checklist](EMPLOYER_PILOT.md). |
| Cloud execution and unattended portal clicks | Not implemented | No automatic final click, credential handling, guessed legal declarations, CAPTCHA bypass or operation while the device is off. |

## Tracking, privacy and release

| Capability | Status | Scope and limits |
| --- | --- | --- |
| [Tracker](web/tracker.tsx) | Implemented and verified | Table, board, calendar, filters, status history, notes, reviewed documents and answers, interviews, follow-ups, offers, CSV export, JSON restore and clearing. |
| Outcome recording | Implemented and verified | Distinguishes applicant confirmation, matching observed receipts, failures and unverified outcomes. Opening a form or clicking Submit alone cannot establish success. Uncertain submissions require review. |
| Desktop reminders | Implemented but awaiting verification | [Website reminders](web/lib/reminders.mjs) require a visible tab. [Extension alerts](extension/alerts.mjs) require optional permission. Only counts and categories appear. Permission handling was tested with a stub and browser denial. Native delivery still needs verification. |
| [Privacy controls](PRIVACY.md) | Implemented and verified | Local processing, separate website and extension storage, explicit sharing, deletion and synthetic network-marker checks. Shared browser profiles expose saved data. Static hosts receive ordinary request metadata. Employers can read fields as soon as they are filled. |
| [Operating costs](OPERATING_COSTS.md) | Partially supported | Static assets, local processing, bounded refreshes and fallback to previous feeds target zero recurring cost. Usage scenarios are estimates. Confirm provider quotas, billing limits and actual usage before release. |
| [Local QA](package.json) | Implemented and verified | 261 automated tests passed. Separate local Chromium runs passed 14 website scripts, four extension scripts and four paired, connected and controlled submission scripts. |
| [Release validation](RELEASE_CHECKLIST.md) | Partially supported | Verified production headers, deployed feeds, ZIP pairing and emulated mobile website. Native print, notification delivery, assistive technology and physical devices are outstanding. |
