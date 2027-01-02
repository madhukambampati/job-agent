# Progress

## 0.6.79 · Local reviewed application and follow-up changes · January 2, 2027 UTC

Based on ce5873d on careerkit/migration. The Lever pilot connects Jobs and pasted posting links to an employer-authorized intake, with separate publication, transfer and delivery checks. A registered employer has to confirm the same posting on its side. The public list is empty. Any prior send or uncertain outcome stays protected across alternate job URLs. No change to private owner access or unattended sending.

Apply shows the saved estimate separately and asks before updating an eligible local draft. The screening editor quotes evidence for a pasted work question, with no automatic answers to sensitive questions. Summary reordering handles independent PDF lines. Remote OK timestamps now use the time of receipt. Tracker links to imported recruiter messages and the applicant can choose a reviewed sender name for follow-up. No mailbox or people provider was connected.

Typecheck, build, 857 Node tests and the static audit passed. All 44 browser workflows passed across runs, including a corrected final paired workflow. The full website suite used an earlier snapshot with affected paths checked again. The audit reported zero active website grants and zero matching employers. See [verification](TEST_REPORT.md) for test results and [pilot requirements](PILOT_READINESS.md) for the next external decisions. This work is local only. No push, deployment, live submission, mailbox, outreach or paid calls.

## 0.6.78 · Local pilots and applicant safeguards · January 2, 2027 UTC

Continued from 1ffbdf0 on careerkit/migration. No hosted update. [Pilot readiness](PILOT_READINESS.md) describes six development areas and the outstanding release decisions. Company-only email no longer counts as proof of delivery. Receipt fields survive normal follow-up edits. Job seekers can review candidate team contacts from an authorized export. The provider, optional sync and Gmail API adapters operate only under test stubs. Public submission has zero matching employers, Outlook is off and Auto Apply practice is offline.

Local verification passed type checking, 844 Node tests, build and 44 Chromium workflows (29 website, 8 extension, 6 paired including submission and 1 simulation). Four screen sizes were checked in an isolated fixture. The static audit verified the exact install assets and loopback extension. See [test details](TEST_REPORT.md). No provider files, mailbox, real employer or applicant data were used.

Next, independently obtain a participating employer's written rights and sandbox test job. For Monid confirm service and retention rights plus an enforceable budget before enabling any real query. Keep the public grants empty pending an approved pilot. Review changes and fetch the latest branch again before any separately approved push.

## 0.6.77 · Local applicant QA and fixes · January 2, 2027 UTC

Starting point f2fc868 on careerkit/migration. Reviewed live 0.6.76 without an owner session. Isolated changes cover collection cooldown and snapshot transparency, direct discovery, pasted links, match evidence, screening examples, extension safety, the first resume step and scheduled follow-ups. Typecheck, build, 831 Node tests and all 44 browser workflows passed locally after retries. See TEST_REPORT.md for failure details and coverage limits. There was no publication or change to delivery permissions.

For the next review, watch a normal scheduled refresh for the precise Remote OK validation code and the shared throttle outcome. Lever imports require authorization. Public delivery, live employer validation and mailbox access remain outside this patch. Do not infer these from fixture receipts or reply tests.

## Current phase

January 2, 2027 UTC · 0.6.76. Fourth QA report.

- **Changed** job link intake in Apply, tenure and data validation matching, wrapped requirement lines, very short descriptions, and the Aggressive description.
- **Limits** unchanged from 0.6.75. Link intake covers Greenhouse and Ashby only.

## 0.6.75

January 1, 2027 UTC · 0.6.75. Third QA report.

- **Changed** letters for jobs outside the applicant's field, example choice, a weak match notice, skill recognition, requirement labels, and the message when a job is opened twice.
- **Verified** with the posting from the report and on 20 open Canadian testing jobs. No word was added to any resume.
- **Limits** public automatic submission still needs each portal's permission and the owner's decision. The feed holds about 7,800 openings, and more needs a licensed provider. Hiring manager search opens a search and does not confirm a person. Gmail alerts need the applicant's own script.

## 0.6.74

Second QA report.

- **Changed** tailoring modes, cover letter structure, header links, the stop for jobs already applied to, and reasons for skills not counted.
- **Verified** on 20 open Canadian testing jobs from the live feed: the resumes differ on 16, the letters on all 20. No word was added to any resume.
- **Limits** on 4 of 20 the resume order was already right for both modes, and the page says so. Public automatic submission still needs each portal's permission and the owner's decision. Saved data keeps its internal `careerkit` names, so nobody loses what they saved.

## 0.6.73

Employer form coverage.

- **Changed** French questions, more wordings of approved facts, lists in two languages, and an optional address on employer forms.
- **Verified** against the public question lists of 314 open Canadian Greenhouse postings, with made-up answers. Nothing was filled in or sent.
- **Limits** most required questions on those forms are still specific to one job or employer, and the applicant answers them.

## 0.6.72

January 1, 2027 UTC · 0.6.72. Phases 2 to 5 of the phased brief, as far as they go without accounts.

- **Changed** the claim check, draft answers, match results, application limits, steps of each application, mail rules, follow-up record, device removal and release safety checks. See [the changelog](CHANGELOG.md).
- **Verified** with made-up data, as recorded in [the test report](TEST_REPORT.md) and the [phase reports](docs/build-plan.md).
- **Not met** a confirmed real application on each system, different Honest and Aggressive results on every job, and a trial with real applicants.
- **Next** the owner's decisions in [the build plan](docs/build-plan.md).

## 0.6.71

January 1, 2027 UTC · 0.6.71. Phase 1 of the phased brief: baseline and safety.

- **Changed** one stop switch over every way an application can leave the private service.
- **Next** phase 2: one fact list for each resume version, a claim check before export and drafted screening answers. Owner decisions are in [the build plan](docs/build-plan.md).

## 0.6.70

January 1, 2027 UTC · 0.6.70. Fixes from an independent desktop test of the public site.

- **Changed** the employer link, resume modes, letter header, document links and page breaks, application details, Tracker duplicates, match evidence, the closest matches and input messages. See [the changelog](CHANGELOG.md).
- **Reported by the tester, not checked here** one application sent by hand on a Lever form with a resume from this site. The employer page confirmed it. No automated application is confirmed.
- **Next** compare the phased build plan with this build.

## 0.6.69

January 1, 2027 UTC · 0.6.69. Lists drawn by employer sites in **Fill this form**.

- **Changed** `scanAny` reads list buttons and comboboxes. `fillAny` opens a list, clicks only an exact option or one unambiguous place, checks that the page shows it and otherwise closes the list. It refuses a button that could send its form.
- **Verified** with synthetic data only, as recorded in [the test report](TEST_REPORT.md).
- **Next** the owner tries **Fill this form** on a real Workday or BambooHR form.

## 0.6.68

January 1, 2027 UTC · 0.6.68. One profile for the site and the extension, address fields, and a record of forms the applicant submits.

- **Changed** `extension/site-profile.mjs` reads the active profile from the site's own tab after a click and checks each value. `extension/form-log.mjs` keeps up to 200 filled forms by address. `planAny` writes the province as each form asks. Tracker accepts `careerkit-form-record` only as a draft.
- **Verified** with synthetic data only, as recorded in [the test report](TEST_REPORT.md).
- **Next** the owner updates the extension, copies the profile and tries **Fill this form** on a real Workday or BambooHR form.

## 0.6.67

January 1, 2027 UTC · 0.6.67. Auto-apply limits, filling more employer forms, receipt emails and stated contacts.

- **Changed** `checkJob` in `cloud/match.mjs` gives the reason a job was left out. `score` in `cloud/worker.mjs` compares the approved resume text with up to 10 descriptions a check. `extension/any-form.mjs` and `extension/fill-form.mjs` read and fill forms on listed application sites after a click. `receiptFor` in `cloud/replies.mjs` links a receipt email to one uncertain application. `publishedContacts` reads printed contacts.
- **Verified** with synthetic data, plus reading and filling one public Workable and one public Jobvite form without submitting, as recorded in [the test report](TEST_REPORT.md).
- **Next** the owner tries **Fill this form** on real Workday, Workable, BambooHR, SmartRecruiters and iCIMS forms, connects a phone and tries one real application.

## 0.6.66

January 1, 2027 UTC · 0.6.66. Auto-apply asks first, and phone alerts.

- **Changed** `ask` in the Auto-apply rules, on unless it is turned off. `autoQueue` then uses the completed-form hold from 0.6.64. A job the owner answered or approved (`owner`) no longer depends on the Auto-apply plan. `cloud/push.mjs` sends empty Web Push messages with a key pair made in the private storage. `public/alerts.js` shows one fixed sentence.
- **Verified** with synthetic forms only, as recorded in [the test report](TEST_REPORT.md). No alert was sent through a real push provider.
- **Next** the owner connects a phone, turns alerts on, imports the private application list and tries one real application.

## 0.6.65

January 1, 2027 UTC · 0.6.65. Answers can be reused, and a form can wait for them on any connected device.

- **Changed** `POST /cloud/jobs/<id>/answer` in `cloud/worker.mjs` continues a held form with the same files. `rememberable` in `web/lib/one-tap.mjs` decides what may be reused. `web/saved-answers.tsx` lists it. `documentBinding` no longer covers saved answers. `apply` compares those one by one.
- **Verified** with synthetic forms only, as recorded in [the test report](TEST_REPORT.md).
- **Next** the owner connects a phone, imports the private application list and tries one real application.

## 0.6.64

January 1, 2027 UTC · 0.6.64. The owner sees the completed form before it is submitted.

- **Changed** `cloud/form.mjs` and `extension/laptop.mjs` read a form again after each pass. `cloud/worker.mjs` holds a filled form as `review` until the owner approves the same answers. `web/completed-form.tsx` shows them.
- **Verified** with synthetic forms only, as recorded in [the test report](TEST_REPORT.md).
- **Next** the owner connects a phone, imports the private application list and tries one real application.

## 0.6.63

January 1, 2027 UTC · 0.6.63. Fewer repeat questions on employer forms.

- **Changed** `decideAnswers` in `extension/form-reader.mjs`, shared by the private service and the extension.
- **Verified** as recorded in [the test report](TEST_REPORT.md).
- **Next** the owner connects a phone, imports the private application list and tries one real application.

## 0.6.62

January 1, 2027 UTC · 0.6.62. Greenhouse jobs shown on an employer's own site.

- **Changed** `greenhouseLink` in `scripts/open-apply-collector.mjs`. The published address is the existing Greenhouse form, so the apply service did not change.
- **Verified** as recorded in [the test report](TEST_REPORT.md).
- **Next** the owner connects a phone, imports the private application list and tries one real application.

## 0.6.61

January 1, 2027 UTC · 0.6.61. More Canadian and testing jobs.

- **Changed** the Open-Apply limits in `scripts/open-apply-collector.mjs`, added 186 reviewed employers in `scripts/open-apply-employers.mjs`, and allowed links from that daily board file to stay longer in `web/lib/publication-window.mjs`.
- **Verified** as recorded in [the test report](TEST_REPORT.md).
- **Next** the owner connects a phone, imports the private application list and tries one real application.

## 0.6.60

January 1, 2027 UTC · 0.6.60. The hiring manager, when the posting names one.

- **Built** `postingContact` in `web/lib/posting-contact.mjs`. The isolated posting reader loads the public posting when the follow-up window opens. Its response policy now also allows Ashby's public job board address.
- **Verified** as recorded in [the test report](TEST_REPORT.md).
- **Next** the owner connects a phone, imports the private application list and tries one real application.

## 0.6.59

December 31, 2026 UTC · 0.6.59. Resume reminders beside employer questions.

- **Built** `answerHint` in `web/lib/answer-hints.mjs`, shown by `web/question-fields.tsx` wherever an employer question is answered. It runs on the device and quotes the saved resume.
- **Verified** as recorded in [the test report](TEST_REPORT.md).
- **Next** the owner connects a phone, imports the private application list and tries one real application.

## 0.6.58

December 31, 2026 UTC · 0.6.58. Fewer repeat questions on employer forms.

- **Changed** `decideAnswers` in `extension/form-reader.mjs`, shared by the private service and the extension.
- **Verified** as recorded in [the test report](TEST_REPORT.md).
- **Next** the owner connects a phone, imports the private application list and tries one real application.

## 0.6.57

December 31, 2026 UTC · 0.6.57. More testing jobs within one tap.

- **Built** `hiringRole` in `web/lib/one-tap-boards.mjs` and its list in `web/one-tap-companies.tsx`. It reads the site's own Canada feed after the followed companies have loaded.
- **Verified** as recorded in [the test report](TEST_REPORT.md).
- **Next** the owner connects a phone, imports the private application list and tries one real application.

## 0.6.56

December 31, 2026 UTC · 0.6.56. One card per opening, and a quieter owner sign-in.

- **Fixed** Jobs listing the same opening twice. `hideBoardCopies` in `web/lib/followed-openings.mjs` drops a job board copy only while the employer's direct posting is in the same result. The feed itself is unchanged.
- **Changed** `web/owner-access.tsx` so the sign-in stays closed until it is chosen.
- **Verified** as recorded in [the test report](TEST_REPORT.md).
- **Next** the owner connects a phone, imports the private application list and tries one real application.

## 0.6.55

December 31, 2026 UTC · 0.6.55. Clear last steps after a human check, and a steadier job list schedule.

- **Built** `web/finish-by-hand.tsx`, shared by Applications and the progress window.
- **Built** `scheduled` in `cloud/worker.mjs` with a cron in `wrangler.jsonc`. GitHub started the two-hour workflow only every 5 to 12 hours from December 27 to 31.
- **Verified** as recorded in [the test report](TEST_REPORT.md).
- **Next** the owner adds the build address described in [Feed refresh](DEPLOYMENT.md#feed-refresh). A confirmed real application is still outstanding.

## 0.6.54

December 31, 2026 UTC · 0.6.54. Greenhouse attachments work on a real form.

- **Fixed** `prepareForm` and `reviewedPlan` in `cloud/form.mjs` and the form lookup in `extension/form-reader.mjs`. A Greenhouse upload that was replaced by its file name counts as attached. The shared fixture now behaves like the real form, and the old code fails on it.
- **Verified** as recorded in [the test report](TEST_REPORT.md).
- **Next** a confirmed real application.

## 0.6.53

December 31, 2026 UTC · 0.6.53. Real confirmation pages and a way to finish stopped forms.

- **Changed** the receipt check. `receiptState` in `cloud/form.mjs` reads the employer's message inside the confirmation panel instead of one exact line. A failure phrase, a hidden message or a different job still gives "unverified".
- **Added** the approved files, "Open form" and "Try again without the cover letter" for stopped forms in `web/one-tap-page.tsx`, and the separate `dataConsent` choice.
- **Verified** as recorded in [the test report](TEST_REPORT.md).

## 0.6.52

December 31, 2026 UTC · 0.6.52. Ashby submit fix found on a real form.

- **Fixed** the submit check in `cloud/form.mjs`. It accepts the one field panel directly beside Ashby's button. The shared Ashby fixture now has the real layout, and the old code fails on it.
- **Tried** one real owner-authorized application. It was prepared correctly, Submit was pressed once, and the employer's image CAPTCHA stopped it. Nothing was confirmed as sent.

## 0.6.51

December 31, 2026 UTC · 0.6.51. Job descriptions in the owner's Apply sheet.

- **Added** the private `/cloud/posting` route in `cloud/posting.mjs`. It reads one Greenhouse or Ashby posting for the owner's review and stores nothing. The text cleaner moved to `web/lib/posting-text.mjs`, shared with the Greenhouse import.
- **Verified** as recorded in [the test report](TEST_REPORT.md).
- **Next** one real owner application.

## 0.6.50

December 31, 2026 UTC · 0.6.50. Local jobs from Canadian employer boards.

- **Added** the Open-Apply dataset as a metadata-only source. The collector is `scripts/open-apply-collector.mjs`, link checks are in `scripts/open-apply.mjs` and reviewed employers in `scripts/open-apply-employers.mjs`. An employer that is not listed is skipped.
- **Raised** the feed limit from 150 to 200 pages. Collection, writing and restoring share one constant.
- **Verified** as recorded in [the test report](TEST_REPORT.md).
- **Next** one real owner application, then review of employers whose Greenhouse links use their own domain.

## 0.6.49

December 31, 2026 UTC · 0.6.49. More jobs in Canada.

- **Added** a bounded catalog of recent Canadian remote jobs to the existing Himalayas source, with full descriptions. The testing searches stay complete and run first.
- **Protected** the release. An interrupted catalog keeps earlier listings and an oversized feed drops the oldest jobs outside Canada.
- **Verified** as recorded in [the test report](TEST_REPORT.md).
- **Next** one real owner application, then local and on-site job sources with clear republication rights.

## 0.6.48

December 31, 2026 UTC · 0.6.48. Redesign and free public launch.

- **Redesigned** the website and extension. Shared colours, type and the band and ticket edges are in `web/style.css`. The home page, job list and motion are in `web/jobs.css` and `web/hero.tsx`. Routes, storage and applying are unchanged.
- **Launch scope** is the free version. Anyone can search, prepare documents and track applications. They submit on the employer’s form.
- **Verified** as recorded in [the test report](TEST_REPORT.md).
- **Next** one real owner application, then more job sources.

## 0.6.47

December 31, 2026 UTC · 0.6.47. Hiring manager follow-up, Gmail reply alerts and employer questions.

- **Added** the two missing steps of the owner's goal, both free and without a new account or company access to mail. See [the changelog](CHANGELOG.md).
- **Measured** 89 public Greenhouse forms from 16 followed or suggested employers. With complete saved facts, 4 needed nothing more. After one round of answers per employer, 84 did. The wording of all 126 required questions on 12 live forms matched the public list.
- **Unverified** the Gmail script in a real Google account. It was run against a synthetic mailbox only.
- **Next** one real owner application, then more job sources. Sending for other applicants needs a decision on running costs and on holding their resumes.

## 0.6.44

December 31, 2026 UTC · 0.6.44 local only, on `a1cd386` restored from the verified handoff bundle.

- **Fixed** lost automatic jobs after a settings save in the private owner queue. See [the changelog](CHANGELOG.md). The new test failed before the change. Revision checks, reservations and receipts are unchanged.
- **Closed** two test gaps. Browser suites could reach real hosts through preconnects and popups, and the owner sign-in suite was in no package script.
- **Verified** as recorded in [the test report](TEST_REPORT.md), including every browser suite. No hosted check, deployment, employer, mailbox or owner account was used.
- **Next** owner decisions stay the same. Approve a release of the local work, then the separate [Lever and Outlook pilots](PILOT_CHECKLIST.md). Public Auto Apply stays deferred.

## Previous local work

December 31, 2026 UTC · 0.6.43 local only, isolated from the original checkout, on `c58a4db`.

- **Completed** the Lever processing disclosure and changed-terms stop, dispatch evidence and migration safeguards, post-authorization receipt window check, and Outlook callback, request and selection protections.
- **Fixed** a private owner pause/stop race using plan revisions. A pre-upgrade owner plan would remain paused until deliberate resumption. A request already issued cannot be recalled. Public Auto Apply remains [offline practice only](AUTO_APPLY_GAPS.md).
- **Verified** 710/710 Node tests, TypeScript, nine targeted Chromium scripts, both local builds, ZIP and budget checks, and the repeated 347-file audit. See [evidence and scope](TEST_REPORT.md). No hosted test or deployment.
- **Blocked** on separate [Lever and Outlook pilot authorizations](PILOT_CHECKLIST.md). Obtain independent administrative approval and controlled environments before external validation. No public employer or mailbox integration is enabled. No real receipt or Microsoft authorization is verified.

## Previous local work

December 30, 2026 · 0.6.42 local development from published `04d7392` in an isolated checkout.

- **Completed** the [offline Auto Apply practice file](AUTO_APPLY_SIMULATION.md). It uses two sample resumes, 15 fictional listings, local scoring and drafting, explicit mock plan consent, a virtual schedule, caps, company holds, duplicate and resume checks, a simulated Tracker, categorized sample Inbox, and receipt recovery without retry.
- **Fixed** the Lever host permission checks during long requests, synchronous shared dispatch claim, Outlook popup consent reset and worker read deadlines. The release check rejects the simulation UI in built website HTML or scripts.
- **Decision** to keep live behavior separate. The fixture program cannot use actual jobs, profiles, accounts, storage, mail or submission services. Website Review queue stays draft-only. Existing per-job approvals, owner gates, limits, unverified reservations and manual fallback remain.
- **Verification** passed TypeScript, 687 Node tests, 12 targeted Chromium scripts, static build, extension checksum, budget and repeated artifact audit. See [test scope](TEST_REPORT.md). No hosted checks run.
- **Limits and next action** are the separate [employer and Outlook authorizations](PILOT_CHECKLIST.md). No live submission or mailbox read is verified. Keep both off until their independent pilots are authorized and validated. Live Auto Apply needs separate design and approval.

## Previous release

December 30, 2026 · 0.6.41 release checks for `careerkit/migration`. Auto Apply stays deferred.

- **Completed.** Recheck host and receipt rights before ledger access and disclosure. Display verified evidence separately from Tracker write success. Keep the role, status and recovery controls readable on mobile. Allow an unsent external draft to reopen from Jobs and keep uncertain attempts on the history path. Use one build setting for Outlook UI, worker and callback generation.
- **Decision.** Keep explicit approval per job, existing caps, duplicate reservations and manual fallback. A failed local receipt write leaves the unverified reservation intact. A receipt check cannot submit documents.
- **Integration.** The published handoff tag at `2c71bcd` failed hosted CI at Inbox folder navigation. The repair at `d1f1ec2` exercises real loopback routing and header checks. Merge `3ce5c80` preserved the production feed request at `4587355` byte for byte.
- **Validation.** TypeScript and 662 Node tests passed. The isolated Chromium fixtures cover employer intake, interrupted Outlook reads, denial before token exchange, receipt revocation and mobile Tracker layout. See [test evidence](TEST_REPORT.md). Consult the Actions and Worker checks on the release commit for hosted results.
- **Blockers and next task.** No public recipient is enabled by this release. No real delivery or mailbox access has been validated. Obtain separate written scope for a compatible non-hiring Lever test posting and an Entra test mailbox before [pilot validation](PILOT_CHECKLIST.md). Keep unsupported employers manual.

## Previous phase

December 30, 2026 · 0.6.40 on `careerkit/migration`. Local code and isolated demonstrations only. Auto Apply remains deferred.

- **Applicant workflow.** A reviewed send can recover a matching receipt on the same screen or in Tracker, without posting the application again. Manual fallback offers optional local document storage and explicit outcome reporting. Exact posting history is rechecked before a private request. URLs with aliases and later stages point to history without inheriting a receipt.
- **Host and mail.** The Lever pilot invalidates stale approvals across operator pauses, enforces the dispatch deadline and pauses on metadata throttling. Outlook checks that the MIME item corresponds to the selected headers. Replies and active filters cannot silently assign an unrelated application.
- **Review queue.** The older simulation denied the matching worker. Local matcher failures now stop with a distinct message, while transient feed failures retain bounded retries. The isolated samples exercise saved filters, three reviews and no send.
- **Validation.** TypeScript, build, extension checks, 660 tests and eleven targeted Chromium scripts passed. [Test details](TEST_REPORT.md) distinguish mocked provider tests from the synthetic GUI.
- **Defects and limits.** Missing upstream evidence, expired tab proof or changed records can still require manual reconciliation. No recipient or Outlook integration is enabled in the public build. Large chunks still trigger a Vite warning.
- **Next task.** With separate authorization, validate one employer-designated test posting, its durable receipt and cross-channel duplicates in a non-hiring sandbox. Obtain separate approval for a dedicated Microsoft mailbox pilot. See [external prerequisites](INTEGRATION_VALIDATION.md) and the [paused upgrade procedure](RELEASE_OPERATIONS.md). No live test or rollout has run.

## Previous phase

December 30, 2026 · 0.6.39 on `careerkit/migration`, local readiness checks only. The separate interactive preview remains on synthetic 0.6.38. Auto Apply stays deferred.

- **Completed.** Single-write pending Tracker records, upfront storage checks, manual documents when permitted, stricter receipt provenance and reuse checks, note-safe receipt recovery and expiry cleanup. The optional employer-side Lever pilot starts with a paused ledger and requires external policy checks, scanning, eligibility, shared capacity and independent receipt permission.
- **Mail and operations.** Outlook MIME parsing stays inside the temporary worker. Expired grants and failed reads stop without retry. Added an [offline release check and rollback plan](RELEASE_OPERATIONS.md). [Gmail](GMAIL_SCOPE.md) is assessment only.
- **Validation.** Type check, website and ZIP checks, 642 Node tests and ten targeted Chromium scripts passed. See [test evidence](TEST_REPORT.md). Live production was not inspected or changed.
- **Decision.** An unverified send stays reserved. An email or editable label cannot turn it into a provider receipt. No new permissions, public recipients, hosted monitoring or mailbox access.
- **Known limitations.** A lost upstream receipt, tab proof loss or identity change can require manual reconciliation. Public jobs remain manual unless explicitly enabled. The owner form checks used fixtures. Live owner authentication remains unverified.
- **Blockers and next task.** Obtain separate permission for the [employer and mailbox pilots](INTEGRATION_VALIDATION.md). Validate a single non-hiring requisition and receipt against the provider's own records. Keep real data, external calls and production promotion out of this stage.

## Previous phase

December 30, 2026 · 0.6.38 on `careerkit/migration`, local only. The earlier 0.6.37 interactive preview remains a simulation. No production change, credentials or new scheduling work.

- **Completed locally.** Added a fresh Lever posting check before an independently approved employer send, a durable employer ledger and explicit Tracker receipt lookup. Removed an early Track action that could block the approved send. Unsupported browser or employer requirements fall back to manual completion.
- **Inbox.** Added paged Outlook headers and explicit selection of which bodies to retrieve. Preserve local email import, manual category and job link review, and strict independence from delivery status.
- **Decisions.** No automated repeat submission, no URLs from messages or responses, no authorization from a public listing. The original tab holds a separate lookup proof, excluded from exports. Only a stored receipt for the same job and attempt can resolve an uncertain response.
- **Validation.** Build, ZIP, type check, 618 unit tests and seven targeted Chromium scripts passed. Browser cases exercised an interrupted delivery with a real temporary SQLite ledger and mock Lever transport. See [test details](TEST_REPORT.md).
- **Defects and limits.** The first extension verification run lost a locally rebuilding ZIP. Capturing the archive before browser tests and rerunning fixed it. Record edits or tab loss can prevent lookup. Lost provider acknowledgments still require manual investigation.
- **Blockers and next task.** No public employer agreements, authorized sandbox, provider validation or Entra configuration. Use the [next-stage checklist](INTEGRATION_VALIDATION.md) for one employer and an independent read-only mailbox pilot after approval. Keep Auto Apply deferred.

## Previous phase

December 30, 2026 · 0.6.37 on `careerkit/migration`, local only. The last verified production release remains 0.6.35. No deployment, provider registration, real application or email was requested for this iteration.

- **Per job.** Eligible paired owners review documents, authorize one request, see actual queue and form states, answer missing facts with the same reviewed files and return to Tracker after an observed result. Unsupported portals remain manual. An uncertain attempt retains duplicate protection. No change to owner eligibility or Auto Apply.
- **Public intake.** Added [employer-side Lever handling](LEVER_INTAKE.md). Controlled UI tests cover valid and ambiguous provider responses and a linked message that cannot confirm either. All public grants remain empty.
- **Inbox.** Added bounded .eml folder and file scans, manual category and application review and an optional [read-only Outlook adapter](MAIL_PROVIDER.md). This build has no provider configuration. Tested consent, denial, identity mismatch, duplicates and opening a linked job using fixtures.
- **CI.** The failing hosted run on `e005bda` expected old draft wording. The correction in `f64b796` passed here. The single verification job now has a 12-minute ceiling with a separate Chromium installation limit and clearer steps. Hosted status still needs a new authorized run.
- **Verification.** TypeScript, all 600 unit tests, 37 configured Chromium scripts and a separate simulated owner-login script passed. The configured variant generated the expected callback and scoped worker policy. See [verification](TEST_REPORT.md) for browser coverage and limitations.
- **Open work.** Live provider behavior is unverified. A direct employer integration requires written approval, a sandbox, defensive upload controls, service-side authorization and duplicate protection. Outlook requires a separate decision on delegated permissions. Next validate an approved non-production employer and confirm the receipt independently. Leave Auto Apply deferred.

## Previous phase

December 30, 2026 · 0.6.36 on `careerkit/migration`, local only. Production is 0.6.35 at `e005bda`.

- Deployment preceded local work. Replayed the requested `c45ddd7` changes on the production base to exclude the separate unpublished roadmap brief. Verified the identical patch, pushed once and checked the Cloudflare build, live pages and extension. A separate CI run failed on stale wording. Corrected that check locally. Details and checksums are in [TEST_REPORT.md](TEST_REPORT.md).
- Added an explicitly approved single-employer submission route with reviewed documents, required facts, profile rechecks, local limits and duplicate checks, a durable unverified marker, and job-specific receipt handling. The release grant list is empty. A real employer must authorize this protocol. Public extension assistance and manual routes retain their own boundaries.
- Tightened private Greenhouse and Ashby confirmation to check a visible acknowledgment, posting and provider. Record the result source and time in Tracker. No new private access or scheduling behavior.
- Added local Tracker Inbox import, categorization, explicit job linking, search, backup, restore and deletion. Membership in Applied never submits a job or changes Tracker status. No mailbox or external service connected.
- Reviewed Monid's discovery tools, terms and possible high-volume costs in [DISCOVERY_AND_COSTS.md](DISCOVERY_AND_COSTS.md). Pricing and any new automation remain proposals.
- Local checks passed for TypeScript, all 573 unit tests, web and extension build, package integrity and asset budget. Nine targeted Chromium scripts passed, including the final repeat after a build overlap. See [browser results](TEST_REPORT.md). There was no live owner sign-in or submission during testing.
- Current blockers are the lack of an authorized employer sandbox and unresolved provider rights. Atypical or localized receipts can stay unverified. Next validate one employer's approved sandbox with synthetic data, including provider-side deduplication and interrupted deliveries. Keep this work local until a new deployment request.

## Previous phase

December 30, 2026 · 0.6.35 per-job application and outcome review. At the time of the initial review production was 0.6.34 at `18c195a`.

- Reproduced the public SDET Canada routing on 0.6.34 in read-only Chromium. Vena's Pinpoint link was a manual bookmark. Lever defaulted to manual even with the extension. See [test evidence](TEST_REPORT.md).
- Changed Jobs and Apply to explain the real route. Connected desktop applicants can use reviewed Chrome autofill on compatible direct Greenhouse, Lever and Ashby forms. Manual applications retain document downloads, copyable details and explicit outcome reporting. No new public submission permission.
- The toolbar returns review, fill or blocked progress to the originating Apply tab. A matching receipt requires an explicit Tracker update and an unchanged review. Tracker shows the source of an outcome. Cloud result matching now rejects ambiguous postings. Owner access, daily limits and scheduled automation are unchanged.
- Local checks passed for TypeScript, 559 unit tests, build, ZIP integrity, asset budget and 16 distinct browser scripts. Connected fixtures covered all three supported desktop routes. The mobile Pinpoint simulation kept the form blank, saved the local draft and recorded uncertainty without claiming delivery.
- Remaining gaps include Pinpoint integration permission, manual portals, cross-document receipt detection, actual owner authentication and live employer validation. No real application or production change was attempted. Next, validate allowed employer sandbox layouts and receipt variants when available. Keep the future Auto Apply brief deferred and await a separate request before publishing.

## Previous phase

December 30, 2026 · 0.6.34 Apply loading fix on `careerkit/migration`. Previous production release was 0.6.33 at `729a23f`.

- GitHub Actions and Cloudflare Workers Builds succeeded for 0.6.33. The live homepage, Canada Jobs, Profile, Apply and Tracker returned HTTP 200. The downloaded extension matched the 0.6.33 manifest, checksum, production site and changed extension files.
- A clean Chromium session and the owner's Safari session opened Apply after the Canada SDET search. The owner's embedded browser failed even on reload and direct entry. Reproduced the same screen on the production bundle by interrupting a queue dependency in an isolated test. The original device's network and error details remain unknown.
- Made the single-job page part of the main entry. Load the review queue, editor and document reader on demand. Isolate editor and queue failures to preserve access to the page and its locally entered details. No owner gate, submission, scheduling, storage key or quota changes.
- The type check, 550 unit tests, standard build and production-origin sign-in build passed locally. The latter opened Apply after a 45-result SDET search, on reload, from Profile and in a new tab with optional modules blocked. See TEST_REPORT.md.
- Released 0.6.34 at `18c195a`. The owner reported successful reload, Profile to Apply navigation and Review queue access in the affected embedded browser during rollout.

## Previous phase

December 30, 2026 · 0.6.33 per-job Apply on `careerkit/migration`, based on 0.6.32 at `ebbc25c`.

- Public applicants start from a direct job with Apply. The review uses the default resume, profile and selected answers. Off preserves wording, Honest prioritizes evidence and Aggressive can surface two existing examples. Missing details, the next employer action and receipt status are visible. The local review queue still only prepares drafts.
- The toolbar can ask for missing factual answers for the active job. Applicants approve filling on supported forms and submit there. External listings, unsupported widgets, declarations and human checks require manual action.
- GitHub verification is in Profile under Site owner settings. It protects private history, approved documents and the limited cloud browser allocation. Existing owner-only Greenhouse and Ashby submissions retain their direct path. Optional Review before sending supports an approved original or tailored DOCX, a selected cover letter and inline questions. Reviewed files for follow-up require the same tab and approved setup within one hour. Uncertain submissions remain locked.
- No changes to owner eligibility, provider credentials, scheduled sending policy, billing or deployment. Real sign-in and employer delivery remain unverified. No new employer integrations or general automatic submission permission. Release requires owner approval.
- Passed locally with synthetic fixtures across runs. Type check, both site build configurations, extension packaging and verification, all 550 unit tests, 16 targeted browser workflows, 2,338 touch checks and additional 320, 390 and 1280 pixel review checks passed. See TEST_REPORT.md for the reruns and remaining limits. The full browser suite was not run for this patch.
- Next task after approval is to fetch and merge feed updates, rerun affected checks and push normally to the migration branch. Do not submit a real application for testing.

## Previous phase

December 30, 2026 · 0.6.32 on `careerkit/migration` · local candidate. The last verified production revision is 0.6.31 at `9e4e286`.

- The job action and navigation now say Apply. Existing addresses and records are preserved. The refreshed Jobs screen has a local SVG illustration, compact phone filters and a desktop split view. Profile leads with the original resume, required contact info and permission to submit. Saving only contact details explicitly leaves an unapproved original temporary.
- A configured owner can enter GitHub sign-in from Apply or Profile. Eligible job cards can remember a validated job for review after sign-in. Visitors continue to use Open form and local tools without signing in.
- A profile draft and the original upload stay in their tab across verification. A verified owner can save the default text and approved original with one save. The employer only receives an application after an explicit tap for an eligible job. Scheduled Auto-apply is unchanged.
- The browser must remain open until the service accepts the job. The Worker can finish afterward. Employer human checks and missing answers still require attention. A saved text-only resume from an earlier visit cannot replace the original attachment.
- Production activation remains blocked on access to the Cloudflare and GitHub account settings for the dedicated OAuth App, Worker secrets and production build flag. See OWNER_SIGN_IN.md. Verify the real sign-in on the owner’s device after configuration. No new service or spending, real application, production push, deployment or Auto-apply activation in this change.
- Owner verification gives specific recovery instructions for expired verification, an unconfigured site, exhausted device slots and rate limiting. Messages use fixed local text. README.md and USER_GUIDE.md describe the current Profile → Jobs → Apply flow.
- Passed locally on December 30 across the release checks. Type check, normal build with extension verification and static budgets, alternate sign-in build, 525 unit tests, 32 standard browser workflows and the additional owner verification workflow passed. Nine layout checks and 2,355 touch target checks passed. The QA label clipping regression is fixed. The extension workflow passed in Chrome for Testing after system Chromium timed out starting the service worker. See TEST_REPORT.md for scope and provider limitations.
- Next release task after provider configuration and owner permission for one push is to fetch and merge the migration branch, rerun affected checks, push normally and verify the deployed sign-in without applying.

## Previous phase

December 30, 2026 · 0.6.31 on `careerkit/migration` · local changes only. The last deployed revision checked was 0.6.30 at `0514a4a`.

- The job card now offers the actual next action. The paired owner's approved Greenhouse and Ashby routes come first on Recommended, then direct destinations within the freshness group. A public visitor can reach an employer form without making a document pack. The same decisions apply to Saved and the recent-job list in Apply.
- Document review keeps the destination visible. Saving to Tracker is optional. Ready rows provide the frozen review files, form or original listing, or a role lookup fallback. Existing records and all internal storage keys remain intact. The private service, Auto-apply and submission limits are unchanged.
- Pinpoint is manual. Vena's public posting and form were independently checked on December 30. The outbound bookmark is time-limited, has no copied JD, and does not replace the Himalayas link. See JOB_SOURCES.md. The missing listing date and permission to automate remain unresolved.
- Owner action remains necessary to enable the GitHub sign-in option on an unpaired browser. No provider configuration, real owner device test, paid service, live submission, production push or deployment in this change. Confirm any live application separately. Keep scheduled Auto-apply off.
- Local verification passed across 523 Node tests, type checking, build, extension verification, asset limits and 15 targeted Chromium workflows during development. The final local desktop and mobile route check used a fixed test clock and blocked outbound traffic. See TEST_REPORT.md. Real phone, provider and employer results remain unverified.
- Next release task after separate owner approval is to fetch and merge only the current migration branch, recheck new bot feed changes and do one normal push. Recheck the Vena vacancy before republishing it beyond the current bookmark period.

## Previous phase

December 30, 2026 · 0.6.30 on `careerkit/migration`. The previous application release was 0.6.29 at `34747de`. Owner approved one release and GitHub verification setup. The deployment and the provider activation are separate checks. No owner pairing, employer submission or Auto-apply activation in release testing.

- Completed the optional owner path through Profile, Jobs and Tracker. The site owner can verify one browser with GitHub when configured. No invitation file or private code entry in this path. The existing private invitation can open Profile and is consumed only with explicit activation. Public tools keep working without login.
- One PDF or DOCX upload supplies both matching text and the explicitly approved original. Profile collects contact details, salary, notice and optional confirmations. Switching the active profile or changing the approved default disarms profile-bound submission. The existing separate setup remains identifiable for previously connected browsers.
- The owner still taps once for each eligible Greenhouse or Ashby job. No extension or reviewed-pack step. The service can continue after the browser closes. A required answer, employer check or unsupported attachment may still stop it. Lever and Workday open the form. The schedule and its controls are unchanged.
- Verified locally with synthetic data. All 515 Node tests passed. TypeScript, static build, asset budget and extension verification passed. A separate opt-in Chromium build rejected a forged return and wrong account, connected a simulated owner, accepted one approved PDF and took one Greenhouse card tap through a closed site to a confirmed Tracker record. Profile fit at 390 and 1320 CSS pixels. All eight controlled employer form scenarios passed. Chromium also passed the complete 1-tap, Profile, Workspace and Tracker test scripts. See TEST_REPORT.md.
- Both provider dashboards require the owner to sign in for configuration. Follow OWNER_SIGN_IN.md for the dedicated OAuth application and four Worker secrets. Keep the build flag off until configured and verify the deployed Profile on the owner’s actual phone. Future pushes require fresh approval and a fetch and merge. Keep scheduled Auto-apply off until the owner checks one real result. Real submissions and the full cross-browser matrix remain untested.

## Previous release · 0.6.29

December 30, 2026 · Direct owner applications. Cloudflare and GitHub checks passed for the approved release. No live invitation was redeemed in testing.

- Setup uses the owner's private invitation and a single device approval. No visible credential or manual code entry. Saved setup updates an open Jobs tab. A failed file change cannot silently apply the previous approval to a replacement file.
- On a ready device the direct card sends the approved original resume and answers without going through the document editor, pack saving, extension or scheduled Auto-apply. Older validated Greenhouse links can resolve to the same hosted form. Duplicates across the card, detail and aliases are protected.
- Recheck destination, scanned form, human checks and receipt identity. Keep the duplicate guard when a challenge appears after an attempted Submit. Status reads continue while visible with work in progress. Opening Tracker directly reconciles outcomes, including the original filename and service date, without uploading the local history.
- Local checks passed on Node 24. TypeScript, all 505 Node tests, the build, extension verification and 335-file static budget passed. Vite still warns about the existing lazy PDF bundle. Local Chromium covered Tracker, workspace, the eight cloud form scenarios and the end-to-end 1-tap flow with synthetic data. Corrected a timing-dependent undo assertion to check the actual ten-second grace period.
- Real device onboarding and a real employer outcome remain unverified. Keep Auto-apply off. Human checks, unsupported forms, duplicate warnings, unknown required answers and free limits can stop an application.

## Previous configuration update · 0.6.28

December 30, 2026 · The 0.6.28 release at e6949dc passed Cloudflare and GitHub CI. The owner authorized a separate first-device pairing configuration update on the same branch. No changes to application behavior, device records or Auto-apply settings.

- All 32 focused checks for Worker configuration, private access, one-time use, approved answers and duplicate protection passed locally. Only the verifier belongs in the Worker configuration.
- Verify deployment through the build status without consuming the owner's code. First-device setup and the first real employer outcome remain for the owner. Leave Auto-apply off.

## Previous local candidate · 0.6.28

December 30, 2026 · 0.6.28 local candidate on `careerkit/migration` after b03a5e4. Production has not been changed.

- P0. Paired Jobs combines the existing public feed with openings from followed Greenhouse and Ashby boards. The site checks three boards at a time, isolates failures and keeps search words and filters in the browser. Unpaired browsing makes no board requests. Links must have the correct tenant and posting identity. An exact public overlap keeps the existing public source dates. Conflicting contract information excludes a listing from full-time results.
- P0. The Jobs list and details use the same 1-tap action. Setup retains a tab-scoped posting reference for 30 minutes, verifies it against the current source and waits for a new tap. A reload, Save, bookmark or missing posting cannot initiate a submission. Existing duplicate checks, the history import, the Jobs / Applications / Settings tabs and the Auto-apply controls remain intact.
- P1. The private Jobs tab uses Profile and Jobs preferences, including the first target title, country, role family, work mode, employment type and pay. Confirmed conflicts stay excluded. Openings with missing data can be reviewed separately. Private-tab adjustments do not rewrite Profile or change scheduled matching.
- Local QA on Node 24. TypeScript passed. All 499 Node tests passed with no skips. All 32 Chromium workflows passed across local runs and reruns. The portal fixtures mapped 94 of 94 supported fields. Built 335 static assets and verified the extension ZIP checksum. The first private detail test expected a link before opening the detail view. The corrected test opens the title and passes at phone and desktop widths. The partner export test initially overlapped a rebuild that removed the generated ZIP. Its rerun against the finished build passed. The build still warns about a large lazy PDF chunk.
- Synthetic layout checks passed at 18 combinations of width and view from 320 to 1440 pixels. A separate paired Ashby check at 320 and 1440 passed during a simulated Greenhouse outage, across setup, reload and posting removal. A removed posting could no longer send from Saved. No real application, employer contact, paid service, deployment or live Auto-apply activation.
- Remaining limitations. Private data sources only serve paired owner devices. Openings vary by board and some lack dates, descriptions or search facts. No real device pairing, employer acceptance or hosted CI execution has been verified for this candidate. Keep Auto-apply off for the owner's first live check.
- Next step requires owner approval. Fetch and merge the latest feed updates from `origin/careerkit/migration`, check the merged result, rerun affected tests and use one normal push only on success. Stop on a conflict or failed check.

## Previous local candidate · 0.6.27

December 29, 2026 · 0.6.27 local candidate on `careerkit/migration`, based on e7203d0. Production is unchanged. This release focuses on the path from a shared Profile resume through relevant jobs to a clearly named application action and Tracker.

- P0. The first visit starts in Canada when the feed covers it. The 12 existing suggested companies seed the followed list. The public site prioritizes their fresh Canadian openings when present in the index. It does not call private boards for visitors. Profile and Jobs remember role family, region, remote or hybrid preference, hours and pay filters. Explicit Reset clears those search filters. An unrelated country visit preserves other saved choices.
- P0. SDET and QA automation titles match across common variants. Search can display labelled alternatives without changing the typed text, hours, location, pay, date or queue. Age warnings start after 30 days. Existing expiry, verification and 90-day publication limits still apply. Missing descriptions have a visible source link. Unconfirmed dates and Canada eligibility remain unknown.
- P0. Jobs, Saved, Apply, Tracker and Profile lead to the existing routes. More tools groups the rest. The start checklist and shared resume selection use existing browser records. Confirm imports to share a default across Profile, Apply and Resume Studio. Unsaved edits stay in the tab.
- P0. Greenhouse and Ashby offer private 1-tap on paired and configured devices. Setup and local document preparation have distinct labels. Lever and Workday use Open form. The owner must separately confirm the original private-service file. Application records, duplicate rules, daily budget, scheduled Auto-apply and its pause/resume controls are unchanged.
- P1. Cards show published facts and pay overlap before upload. After upload the estimate links to resume evidence and identifies requirements without evidence. Saved facts populate setup for confirmation. Personal declarations and conflicting pay or notice units stop for review together. A posted salary range cannot silently replace a saved expectation.
- Local validation on Node 24 passed. TypeScript and the clean production build passed, including the extension checksum and 335-file asset budget. Vite reported the large lazy PDF chunk. All 488 Node tests passed with zero skips. All 32 Chromium workflows passed across local runs and targeted reruns (21 site, six extension and five paired or submission workflows). All 18 synthetic layout checks passed at widths from 320 to 1440 pixels. Controlled forms mapped 94 of 94 supported fields and left manual questions untouched.
- Fixed a millisecond mismatch in a synthetic posting expiry, outdated selectors for the new actions and a recent-history assertion after Reset. Used Playwright Chromium for unpacked extension tests because the system browser blocked them. Reran the affected checks. The existing partner-export fixture passed after updating the entry action. CI duration on GitHub remains unverified.
- No employer was contacted. No deployment, paid feature, new route, automatic retry, Auto-apply match threshold, automatic per-job tailoring, alert or Tsenta integration was enabled.
- Remaining limitations include unavailable job descriptions, undated or absent feed coverage, and employer or human checks that require manual work. Actual acceptance by a live employer and setup on the owner's phone remain unverified. Leave Auto-apply off for the owner's first check.
- Next step after local validation is owner approval for one push. Fetch and merge the latest `origin/careerkit/migration`, rerun affected checks and stop on any conflict or regression. Only an approved normal push may trigger the existing Cloudflare build.

## Previous release · 0.6.26

December 29, 2026 · 0.6.26 candidate on `careerkit/migration`, based on 25b479d. It adds duplicate protection across tools, the application overview and a 1-tap flow that never needs a laptop. The owner asked for a simple, free, automatic flow, so the 1-tap page became three tabs and connected devices see one kind of automation. The Tsenta API option is on hold.

- TypeScript, 473 Node checks, the build and 32 Chromium workflows passed with synthetic data. The 1-tap workflow ran again after the last link fix. Nothing was submitted to an employer.
- The owner's exported history was checked locally against the live public job lists of eight suggested employers. The history stays outside this repository.
- A read-only check of 503 public Greenhouse board names found 166 open boards. Nine had matching Canadian testing jobs, not counting an internal board and an unrelated food quality role. Ashby could not be checked from the build machine, so the owner's device does that through the private service.
- Not verified. The import and overview on the owner's paired phone, and a live employer accepting a cloud Submit.
- `partner-export-smoke` still needs its timing fix.

## Previous release · 0.6.25

December 27, 2026 · 0.6.25 on `careerkit/migration`, based on 3c18985. It adds the owner's laptop queue for Lever and Workday.

- The packaged extension and the real Worker ran together in Chromium against synthetic Lever and Workday pages. Covered: submit, unanswered question, human check before and after Submit, closed job, Workday steps after sign-in, turning off. Eight public Lever forms were read offline. Nothing was filled or submitted on an employer site.
- Fixed a timing gap in the Autopilot browser test that failed once in GitHub Actions for 0.6.24.
- TypeScript, 464 Node checks, the build and the Chromium workflows passed. `partner-export-smoke` can time out in the website's employer form check when other suites run beside it, on 0.6.24 code as well. It passes alone. The timing still needs a fix.
- Not verified. Whether Lever shows its human check to the owner's Chrome, any live Workday tenant, and Chrome's own permission prompt.

## Previous release · 0.6.24

December 27, 2026 · 0.6.24 candidate on `careerkit/migration`, based on ca0ddf0. It adds private auto-apply and Greenhouse forms embedded on employer sites.

- Node 24. TypeScript, 460 Node checks, the build and all Chromium workflows passed. Live read-only checks found 15 matching Canadian jobs at six suggested employers and read the Okta and Konrad forms. Nothing was filled or submitted on an employer site.
- Not verified. A live employer accepting a cloud Submit, and the deployed service on the owner's paired phone.

## Previous interface · 6494c1f

December 26, 2026 · AspirantsForYou website presentation on `careerkit/migration`, based on b2dd25d.

- Replaced the desktop sidebar with top navigation, Documents and Profile menus. Job search now uses a lightweight paper plane illustration, a highlighted first result, compact rows and a full-width detail view. Mobile keeps its bottom navigation.
- The first result follows the existing sort order. Its estimate and evidence use the existing match engine. The four illustrated steps describe the review path. They do not initiate an application. No changes to job feeds, scoring, submission rules, the extension or personal data storage.
- TypeScript, the production build and 452 Node tests passed. Eight local Chromium suites passed, covering navigation, job details, resume matches, direct links, feed updates, touch targets, browser workflows and Autopilot loading recovery. The touch audit found zero issues across 2,277 targets. A synthetic resume check at ten widths from 320 to 1500 CSS pixels found no horizontal overflow.
- Next checks are deployment verification and real low-memory phones including iOS Safari. No applications were sent during these tests.

## Previous interface · 7282e95

December 26, 2026 · AspirantsForYou interface refresh on `careerkit/migration`, based on 9c7e704. The extension stays at 0.6.23.

- Completed the responsive navigation, new themes, job list and detail views, dashboard, tracker, Autopilot queue, application review and document tools. Local career records keep their original keys. The website uses a bundled font, compressed artwork and SVG icons. At 820 CSS pixels and below the initial view renders up to ten jobs and uses a gradient in place of the landscape.
- The build, TypeScript, 452 Node tests and the first Chromium workflows passed. The touch audit checked 2,202 targets across 320, 390 and 768 CSS pixels. See TEST_REPORT.md for the complete run.
- Resolved overlapping source controls, a stale score after import, a preview comparison showing the wrong document, and misleading empty saved results. No job source or employer authorization changes.
- Remaining checks include real low-memory phones and iOS Safari. The existing paired-device checks for private 1-tap remain separate. No employer submission is part of UI testing.

## Prior release · 0.6.23

December 26, 2026 · 0.6.23 candidate on `careerkit/migration`. It reduces repeated one-tap questions and keeps link addresses from Word resumes. The public feed refreshed at 16:36 UTC and StoreSignal recovered on schedule.

- Tests on Node 24. TypeScript, 450 Node checks, the build and all 31 Chromium workflows passed.
- The deployed Worker's employer list lookup, browser start and a live Submit still need the owner's paired device.

## Prior release · 0.6.22

December 26, 2026 · 0.6.22 candidate on `careerkit/migration`. The public feed had no software testing job that one-tap could complete, because most Canadian QA listings come from boards that link to their own pages. Company jobs closes part of that gap.

- Seven suggested employers had Canadian software testing openings on December 26. Six use supported forms. Okta uses its own form and offers a link only.
- Greenhouse lists were read live through the new code for seven employers. The Ashby response was checked with one real employer list outside the Worker. Neither has run in the deployed Worker yet.
- Tests on Node 24. TypeScript, 448 Node checks, the build and all 31 Chromium workflows passed.
- Next. Owner approval to publish, then one real application chosen by the owner.

## Prior release · 0.6.21

December 26, 2026 · 0.6.21 candidate on `careerkit/migration`. The owner approved a private one-tap Apply that submits from the cloud, for one person, within the Browser Run free plan.

- `cloud/` holds the request checks, the form scripts and a Worker with one Durable Object queue. Only `/cloud/*` runs code. Other paths stay static.
- In Cloudflare's browser, synthetic Greenhouse and Ashby forms completed the whole flow with upload, one Submit and confirmation, in 5 to 8 seconds each.
- On three live Greenhouse forms and one live Ashby form the fill step completed with synthetic details. Uploads were simulated or blocked and Submit was never pressed.
- Lever returned "Your request was blocked" for its own scripts in the cloud browser. The earlier Lever fill result there was misleading, and one-tap excludes Lever.
- Tests on Node 24. TypeScript, 442 Node checks, the build and all 31 Chromium workflows passed. A Wrangler dry run listed the expected bindings. The Browser Run binding has not run in a deployed Worker yet.
- Not yet known. Whether live employers accept a cloud Submit or ask for an emailed code. Next. Owner approval to publish, then one real application chosen by the owner.

## Prior release · 0.6.20

December 26, 2026 · 0.6.20 candidate on `careerkit/migration`. The live StoreSignal source had failed validation since December 25 because its holiday sample had 3,465 rows, not 5,000. The higher listing limit from 0.6.8 had therefore never reached the live site.

- The collector read the current public sample in three requests and kept 1,200 listings, 131 of them in Canada.
- A walkthrough of the local build with live jobs, on desktop and mobile sizes, showed unrelated direct jobs first after a resume upload. Testing roles now lead for a testing resume.
- Tests on Node 24. TypeScript, 431 Node checks, the build and all 29 Chromium workflows passed.
- Next. Owner approval to publish 0.6.20, then confirm that StoreSignal recovers after its retry time.

## Prior release · 0.6.19

December 26, 2026 · 0.6.19 on `careerkit/migration`, published with passing GitHub checks. A check of 47 live Canadian testing jobs found company copy counted as unmet requirements.

- For one applicant's resume, matches at 60% or above rose from 17 to 22 of 47. A comparison with 0.6.18 found no genuine requirement dropped.
- 0.6.18 filled all approved fields on one live Greenhouse, Lever and Ashby job with synthetic details. Uploads were blocked and nothing was submitted.
- Tests on Node 24. TypeScript, 429 Node checks, the build and all 29 Chromium workflows passed.

## Prior release · 0.6.18

December 26, 2026 · 0.6.18 on `careerkit/migration`, published with passing GitHub checks. The Word export, which the extension attaches to employer forms, had no page fitting. PDF export did.

- An applicant's two-page resume had exported to Word as three pages in all three templates. It now exports as two in each, rendered with LibreOffice. Microsoft Word was not available to check.
- Tests on Node 24. TypeScript, 426 Node checks, the build and all 29 Chromium workflows passed.

## Prior release · 0.6.17

December 26, 2026 · 0.6.17 on `careerkit/migration`, published at `97cf38f` with owner approval. The Worker build succeeded and the live ZIP matched its checksum. The GitHub check failed in `extension-smoke`, which read the saved profile before Settings had loaded it. That test now waits. The workflows after it did not run on GitHub for this release. An exported resume and letter were checked visually from an applicant's PDF, which was not stored in the repository or sent anywhere.

- Six bullets and two education lines had been split across paragraphs, and three profile links had lost their addresses. All now export complete. The two-page original still exports as three pages in the classic and compact templates.
- The intermittent `connected-smoke` timeout was reproduced. When the toolbar opens during a page load, Chrome sometimes gives the popup no page address, and the popup showed unrelated tools. It now says so. Reopening it restored access every time this was observed.
- Tests on Node 24. TypeScript, 424 Node checks and the build passed. 28 of 29 Chromium workflows passed in the full run. `connected-smoke` failed on a missing null check in its new wait, which was corrected. It then passed 9 of 9 runs and used the reopen step once.

## Prior release · 0.6.16

December 25, 2026 · 0.6.16 on `careerkit/migration`, published at `326a893` with owner approval. The Worker build and GitHub check succeeded and the live ZIP matched its checksum. Drafts for six live Canadian QA postings on Lever were reviewed locally with an applicant's resume, which was not stored in the repository or sent anywhere.

- The reader had kept only the introduction of each posting (1,145 to 1,943 characters). It now reads 4,174 to 6,146 characters, including requirements. Match estimates changed from 50% or unavailable to between 36% and 68%.
- The cover letters had contained no work history because every resume bullet opened with a topic label. All six now use three examples from the resume.
- Tests on Node 24. TypeScript, 423 Node checks and the build passed. 28 of 29 Chromium workflows passed in the full run. `connected-smoke` timed out waiting for the Tracker popup. It then passed 10 of 12 repeat runs, and the unchanged 0.6.15 code failed the same step in 1 of 5. The cause is not known.

## Prior release · 0.6.15

December 25, 2026 · 0.6.15 on `careerkit/migration`, published at `1f06101` with owner approval. The Worker build and GitHub check succeeded and the live ZIP matched its checksum. The description reader and field scanner were run on one live job from each of the 37 employers with a direct Greenhouse, Lever or Ashby link in the live Canada feed. Nothing was filled or submitted.

- 34 postings loaded. One had closed and two hosts were outside this environment's network access. 33 descriptions were read with a matching title and employer. The exception publishes no description on its form page.
- 30 of 34 forms offered name, email and resume. Three ask for a legal name, which stays manual. One was in French and offered only the resume. It now offers six fields.
- Tests on Node 24. TypeScript, 422 Node checks, the build and all 29 Chromium workflows passed.

## Prior release · 0.6.14

December 25, 2026 · 0.6.14 on `careerkit/migration`, published at `c39d0c7` with owner approval. The Worker build and GitHub check succeeded and the live ZIP matched its checksum. The packaged extension ran the complete path on one live public job each at Greenhouse, Ashby and Lever: job card, one-time description read, draft review, transfer, toolbar field review and approved fill.

- The site was a local preview with one synthetic listing per real posting URL. Contact details and resume were synthetic. Uploads and all other requests after filling were blocked and Submit was never clicked.
- All selected fields and files were filled and still present three seconds later: 6 on Greenhouse, 4 on Ashby and 4 on Lever.
- Lever's own CAPTCHA script was loaded. Its idle frames did not stop the review, and no challenge was solved. When that script was blocked, the extension stopped and asked for verification.
- Two defects were found and fixed. Descriptions were refused when the listing used the employer's board name, which affected all 29 Veeva listings in the measured Canada feed and could affect others. Greenhouse first and last names were left empty when only a full name was known.
- Tests on Node 24. TypeScript, 422 Node checks, the build and all 29 Chromium workflows passed.
- Not tested. An accepted resume upload, a real submission and employer receipt.

## Prior release · 0.6.13

December 25, 2026 · 0.6.13 on `careerkit/migration`, published at `d95e265` with owner approval. The Worker build and GitHub check succeeded and the live ZIP matched its checksum. The owner allowed this environment to reach public Greenhouse, Lever and Ashby pages, so the field scanner was run on live forms for the first time.

- Twelve live public forms, four per provider, with their own page scripts running. Every approved contact field and document was filled and still present 2.5 seconds later. Values were synthetic. All requests other than page loads were blocked after filling and Submit was never clicked.
- The scanner and filler ran in an isolated world as in the extension. The toolbar, its permission prompt and the approval steps were not exercised on live sites. The hCaptcha script was blocked, so an inactive frame was simulated on the Lever pages.
- Lever and Ashby pages try to upload the resume as soon as it is attached. The approval notice already says this.
- One of twelve forms used an unrecognized LinkedIn label. It is now matched. One Greenhouse employer publishes no title or description on its form page, so that page cannot be read.
- **Check 10 Greenhouse descriptions** on the live 0.6.12 website read 10 of 10 postings. The requests carried no referrer, cookie or resume text.
- Tests on Node 24. TypeScript, 420 Node checks, the build and all 29 Chromium workflows passed.

## Prior release · 0.6.12

December 25, 2026 · 0.6.12 on `careerkit/migration`, published at `5ea2eaf` with owner approval. The Worker build and GitHub check succeeded and the live ZIP matched its checksum. Board jobs previously ended at a saved document pack with no route to autofill.

- The review sheet for a board job accepts a pasted Greenhouse, Lever, Ashby, Workday, SmartRecruiters or iCIMS posting. The applicant confirms that it is the same job.
- Tests on Node 24. TypeScript, 420 Node checks, the build and all 29 Chromium workflows passed. The board path was checked with a controlled Lever page: paste, approval, one form opening, a clean posting link in Tracker and removal from the list.

## Prior release · 0.6.11

December 25, 2026 · 0.6.11 on `careerkit/migration`, published at `85636bc` with owner approval. The Worker build and GitHub check succeeded and the live ZIP matched its checksum. The owner asked for development to continue without a prompt at each step.

- The queue page skipped every job board listing, including about 40 Canadian QA roles with public text. It now ranks them in a separate Job board matches section.
- Measured locally with a real applicant resume on the live December 25 Canada feed, QA role. 38 board candidates, 37 loaded within the five page budget. 3 reached 70%, 14 reached 60% and 27 reached 50%. The resume is not in the repository.
- Tests on Node 24. TypeScript, 419 Node checks, the build and all 29 Chromium workflows passed.
- Remaining. A live Greenhouse request from a browser, autofill on a live employer site, and a shorter extension read for Lever and Ashby descriptions. The one-time approval in that read is deliberate and was not removed.

## Prior release · 0.6.10

December 25, 2026 · 0.6.10 on `careerkit/migration`, published at `a0fd3f0` with owner approval. The Worker build and GitHub check succeeded and the live ZIP matched its checksum. 0.6.9 was published at `eb74c5d` with owner approval. The Worker build and the GitHub check succeeded, and the live extension ZIP matched its checksum.

- Added a one-click check of up to ten Greenhouse descriptions in the queue, title ordering for jobs without text and lower ceilings for thin evidence. See the changelog.
- Measured on the live December 25 Canada feed. 169 of 439 listings are direct and none has a description. By portal: 50 SmartRecruiters, 33 Lever, 29 Greenhouse, 23 Ashby and 34 City of Edmonton. For the QA role, 9 direct listings await text. Six are Veeva test or quality roles on Lever and only two are on Greenhouse, both biotech quality operations. This release therefore does not fill a Canada software QA queue. Lever text needs the desktop extension or a paste.
- Tests on Node 24. TypeScript, 418 Node checks and the build passed. 28 of 29 Chromium workflows passed in the final parallel run, including the new `batch-lookup-smoke.mjs`. `browser-smoke.mjs` timed out once waiting for the Tracker page during that run, passed in the previous full run and then passed three of three runs alone. The later 0.6.12 review found the cause: six workflows share port 4173 and the ad hoc parallel groups let one stop another's preview server. Run those six in sequence. Checks that pinned the old 79% ceiling for one to three criteria were updated on purpose.
- Not tested. A live Greenhouse request from a browser. The checks intercept every request.
- Next. Owner approval to publish 0.6.10. Then shorten the extension read for Lever and Ashby jobs in the queue, and look for more licensed Canadian QA sources.

## Prior release · 0.6.9

December 25, 2026 · 0.6.9 on `careerkit/migration`, published at `eb74c5d`. 0.6.8 was published at `eb5e59d` with owner approval. The Worker build succeeded and the live home page shows the new name.

- The 0.6.8 GitHub check failed after release. The sidebar name was clipped with the runner's wider font. Fixed, and the check now also measures a wide fallback font.
- Offline replay of six public form pages, two each from Greenhouse, Lever and Ashby. With 0.6.8, both Lever and both Ashby pages filled nothing, and Greenhouse missed both documents. With 0.6.9 every approved field and file was filled on all six. Scripts were removed, values were synthetic, and no employer site was contacted from the test browser.
- Added `real-layouts-smoke.mjs` with synthetic markup in those structures, visible challenge stops and a check that no button is clicked.
- The queue opens the next ready draft after a handoff. Workday, SmartRecruiters and iCIMS pages offer copy buttons for saved details.
- A local run with a real applicant resume imported the PDF and prepared drafts with no outside request. The document is not in the repository. With a 40% minimum, Canada QA results had no ready drafts because all 135 direct Canadian listings lack descriptions.
- Known gaps. Descriptions for direct listings are the main limit on the automatic queue. A listing with one matched term can still score 79%. No real application was submitted or tested end to end.
- Next. Owner approval to publish 0.6.9.

## Prior release · 0.6.8

December 25, 2026 · 0.6.8 on `careerkit/migration`, published at `eb5e59d`. The owner asked to rename the product to AspirantsForYou, keep customer data off our systems and continue development toward an assisted apply flow at no server cost.

- Renamed visible text, extension, share image, downloads and living documents. Internal `careerkit` storage keys and import kinds are unchanged on purpose. Renaming them would hide saved records.
- Direct listings. Replaying the December 24 StoreSignal file through the collector raised output from 650 to 1,200 listings, Canada from 94 to 129 and QA from 23 to 31. The live snapshot held 4,296 listings against the 6,000 build limit. Listings available on another day will differ.
- Post-release check of 0.6.7. Home, Canada jobs, Apply, Autopilot, Tracker, Help and the feed returned 200, a missing route returned 404, the published ZIP matched its checksum, and the feed reported no failed sources.
- Verification on Node 24. TypeScript, 417 Node checks, the build and 27 Chromium workflows passed. A screenshot review found the longer name clipped in the sidebar. Fixed, with a check added to the workspace workflow.
- Next. Owner approval to publish. Then check autofill on real public forms without submitting, open the next approved job from the queue, and extend Workday help.

## Prior release · 0.6.7

December 16, 2026 · Phase 11 · The owner approved release of 0.6.7 from `careerkit/migration` to the existing job-agent Worker. Backup `backup/direct-listings-96ff78c` preserves the previous 0.6.6 revision `96ff78c`. The production URL and infrastructure are unchanged.

- Discovery now builds optional employer-only country pages in groups of 40, without changing canonical feed identity or freshness. New and old manifests remain readable. Existing authorization, attribution, expiry and search checks apply.
- Baseline 390 passing Node tests. Employer pagination and fallback checks passed in the 394-test run. An isolated replay of the 03:53 UTC public snapshot found 116 unique direct Canadian listings and two Canadian SDET results. The replay is evidence from that snapshot only.
- Direct Apply now drafts both documents from a selected resume, fills local contact details and produces editable, downloadable files. Title-only drafts are unscored. A permitted public Greenhouse lookup can include form questions on request. Reviewed descriptions can be reused for the same unexpired tab-scoped pick.
- The website has its own employer-hosted review protocol. A synthetic cross-origin application received reviewed contact fields and two DOCX files with no extension installed and no form submission. A login blocked prefill. The separate desktop extension can start a job from a supported employer tab, then offer an exact-form Apply shortcut for reviewed documents. In the controlled runs, only the applicant submitted.
- Verification complete on `787a68c` and `ad79749`. TypeScript, 416 Node checks, 27 Chromium workflows, the build, extension verification and static file budget passed. The touch scan checked 2,265 controls with no reported size issues. The candidate ZIP paired to the existing Worker origin passed standalone preparation in a separate isolated browser. See TEST_REPORT.md for coverage and limitations.
- Current limitations and blockers. No live employer has authorized the website integration. Web and extension grants remain separate. Public direct ATS forms still require a manual handoff or permitted desktop assistance. No new infrastructure or recurring costs. Verify the public routes, employer pages and published ZIP after the production build. Obtain separate employer authorization and validate an actual nonproduction form before enabling any destination.

## Prior release · 0.6.6

December 16, 2026 · Phase 11 · 0.6.6 employer submission pilot. Same branch `careerkit/migration`. Base `f58af91`, backup `backup/before-employer-review-f58af91`. The owner approved release of the tested site and extension to the existing job-agent Worker. Release candidate `0bad18e`. Check the public ZIP, production origin, feed and GitHub checks after deployment. Both employer registries remain empty. The Worker configuration is unchanged.

- Completed. Verified public vendor documentation and the live Canada index. Added dedicated publisher support, grant withdrawal and safer Lever extraction in `ac3a58f`. Connected the exact job to the review queue, paired Chrome review and recoverable Tracker draft in `cc95e01`. Minimized offers are bound to one extension tab and the current session. No new host permission.
- Tests. Baseline 379 Node tests. Final type check, 390 Node tests, 27 Chromium workflows, static build, extension checksum and asset budget passed. The controlled integration checked both attachments, consent, receipt matching, archive recovery and duplicate protection. See [test report](TEST_REPORT.md).
- Current defects and limitations. The original queue could never route a dedicated intake job. This is fixed locally. A changed validation error in the first restore implementation was corrected. No known failing automated checks. The Canada SDET snapshot had two direct openings and neither listing included a description. The exact instant of a reset during initial claim has code review only. Real employer acceptance, native-device QA and assistive technology remain unverified.
- Architecture and cost. Keep separate publication and intake grants, local scoring, explicit selection, one short-lived batch, durable unverified attempts, no blind retries and no background employer reads. No paid services, cloud credentials, account automation or remote processing. Existing quota and three-board budget unchanged.
- Blockers and next task. No commercial publication grant or intake approval for a live employer is configured. Seek one employer-controlled test environment and evaluate SmartRecruiters partner access. Obtain staging receipts and verify employer-side deduplication before any activation. [Research and invitation](AUTO_APPLY_RESEARCH.md) are ready. Nothing has been sent. Do not promote this as unattended public submission.

## Previous release · 0.6.5

December 16, 2026 · Phase 11 · 0.6.5 release checks on `careerkit/migration`. Local recovery branch `backup/audit-dec16-c1394c8`. Baseline 355 passing Node checks. The scheduled refresh at `af31a2b` was preserved.

- Completed provider failure isolation, software QA classification and scoring parity (`4383a16`), evidence-based edits for short resumes (`2dbccc2`), paired extension practice (`57ab2d3`), integrated queue, answer preview, review reservation and default resume (`a069885`), and cross-tab status and mode continuity (`1fae90a`).
- Local release checks passed. TypeScript, 379 Node tests, all 27 unique Chromium scripts, static budget, paired ZIP integrity and npm audit. Six controlled form fixtures mapped 94 of 94 supported controls and left 30 manual controls alone. Three tested ZIP handoffs include a synthetic receipt. See [test report](TEST_REPORT.md).
- Current limitations and blockers. The 03:53 UTC snapshot contained 34 direct software QA openings awaiting descriptions worldwide, including six in Canada. No direct QA descriptions qualified for automatic ranking. Single-job retrieval requires consent. Redistribution rights, signed employer access and native device QA remain open. No approved employer is enabled. No known critical regression in the tested workflows.
- Architecture and cost. Local drafts, opt-in reuse, one shared queue, opt-in checks while hidden, no background portal reads or sends. Same static Worker and schedule. No paid services or identity storage added.
- The Worker at `287a53c` passed live routes, headers, six startup checks, three privacy replays, the Canada SDET check and the published ZIP on three intercepted portal forms. GitHub CI detected a transient 320px overflow on Privacy. Reproduced with wide system fonts and a delayed media query callback. The breakpoint now hides desktop controls immediately. The rebuilt site and strengthened support smoke passed including the 320px delayed case.
- Next task. Confirm the responsive fix in the remote workflow and published assets, then pursue authorized full-description sources for Canada and an employer sandbox under [the onboarding protocol](EMPLOYER_PROTOCOL.md).

## Previous release · 0.6.4

December 16, 2026 · Phase 11 · CareerKit 0.6.4 release verification. Branch `careerkit/migration`, local backup `backup/before-round-five-report-58dff07`.

- Completed Phase A. Source-verified ATS destinations, version 6 publication limits, SmartRecruiters metadata parser, external save-only path and direct-only queue. Filtering, pay ranges and first-visit theme also changed.
- Completed the controlled Phase B path. Greenhouse, Lever and Ashby fixtures cover picked descriptions, reviewed documents, screening answers, permission, overlay and return of matching progress and receipt evidence.
- Phases C and E provide posting checks, document preparation and manual checkpoints. Multi-step adapters for additional portals are controlled fixtures only. Workday credentials and email are never accessed.
- Phase D retains an opt-in local scan and review queue. Covered canonical duplicate detection, three retry limit, caps, interview pause and recovery. Live unattended submission is blocked. The approved employer registry is empty.
- Round 5 findings addressed with weighted score explanations, grounded document changes, coverage reporting and stale feed filters. TypeScript, 355 Node tests, 26 Chromium scripts, static budget, SHA-256, dependency audit and 2,122 score comparisons passed. See [test report](TEST_REPORT.md).
- Current limits include missing publisher descriptions, limited sponsorship evidence, unverified live ATS layouts and physical device coverage. Save-only drafts do not consume slots. Reusing a reviewed job’s master resume instead of its tailored file is blocked.
- Next verify Worker release metadata and the production-paired ZIP on the existing origin. Employer onboarding requires separate [written scope, sandbox and release checks](EMPLOYER_PROTOCOL.md). No new service, login or spend.

## Previous release · 0.6.3

December 16, 2026 · Phase 11 · Round 5 release verification on `careerkit/migration`. Local backup `backup/before-round-five-53b6daa` preserves the prior site.

- Completed in 0.6.3 — opt-in single-posting Greenhouse lookup, weighted ranking across result pages, corrected QA evidence and requirement sections, below-minimum one-time previews, deferred document code and route recovery. See [the test report](TEST_REPORT.md).
- Local checks passed — 310 Node tests, TypeScript, static budget and extension verification, all 25 Chromium scripts and an offline comparison of 2,122 cached descriptions. The first mobile card and pagination test regressions were resolved and retested.
- Retain the 70% default and review gate. Preparation remains local. Only a deliberate public description lookup contacts Greenhouse. No new backend, paid service, employer approval or automatic submission.
- Current limits include unverified live posting responses, user-specific match quality and native Safari coverage. The reported network stall could be simulated but did not occur naturally in six pre-release attempts. No known local release blocker.
- Next task — verify the same Worker, job index version 5, dedicated reader policy, extension ZIP and live navigation after publication. Keep automatic delivery blocked pending [employer authorization](EMPLOYER_PILOT.md).

## Previous release · 0.6.2

December 16, 2026 · Phase 11 · Round 4 release verification, version 0.6.2 on `careerkit/migration`. Backup `backup/before-round-four-74e75c9` preserves the earlier revision. The scheduled public collector advanced the same branch to `ecf45f8` before the fixes.

- Completed review outcomes, template messaging, import warnings, contact suggestions, layout fixes, evidence and ranking revisions, age and sponsorship filters, mobile controls, search and share metadata. See [the retest report](TEST_REPORT.md).
- Baseline 261 Node checks. Clean build 289 checks, type checking, static budget and extension checksum passed. All 23 Chromium scripts passed on the local candidate with synthetic data. First-run port conflict and old direct-list expectation were resolved.
- The public refresh recovered Remote OK at 00:18 UTC. Source delays and missed scheduler events remain possible. Collection stays separate from personal data. Listing age and missing work permit evidence never establish expiry or eligibility by themselves.
- No paid services, new permissions or backend. The shipping employer registry remains empty. No real submissions or employer contacts. Remaining constraints include ambiguous natural language, icon-only profile links, source coverage and untested devices.
- Next tasks are post-deploy smoke checks of the existing Worker and an owner-controlled comparison on the original resume. Employer submission remains blocked pending [authorization and pilot validation](EMPLOYER_PILOT.md). Observe the next scheduled refresh.

## Previous release · 0.6.1

December 15, 2026 · Version 0.6.1 · Employer intake and acceptance testing on `careerkit/migration`. Local backup `backup/before-authorized-delivery-8ffbb79` points to the prior live version.

- Completed the opt-in browser batch sender, exact employer registry, job eligibility checks, default denial, two local attachments, one-use permission, receipt matching and outcome handoff. Autopilot, Help and extension options explain availability. No server, new host permission, paid service or billing change.
- Baseline 245 checks passed. Updated type checking, packaging and 261 Node tests passed. The 14 website, four extension and four workflow scripts passed locally. A concurrent run interrupted a download on a shared preview port. Running the website and paired suites separately resolved it. The Chromium round trip used the actual exported packet and actual extension outcome with an intercepted test employer.
- No real employer has approved the protocol. The production list is empty and connections are blocked. No real submission, outreach, employer login or credentials were used. Live behavior and real tenant permissions remain unverified. Continue using the supervised application path for public listings.
- Next work is [a private, authorized staging pilot](EMPLOYER_PILOT.md), including employer-side deduplication, receipt reconciliation and revocation. Continue the open device checks below.

## Previous release · 0.6.0

December 15, 2026 · Phase 11 · Version 0.6.0 is live on [CareerKit](https://job-agent.madhukambampatiqat.workers.dev/jobs/canada/) from `careerkit/migration`. The protected starting point is `backup/before-guided-apply-de9891e`. Historical checkpoints below reflect the scope at their dates.

- Completed scope is recorded in [FEATURE_MATRIX.md](FEATURE_MATRIX.md) and [USER_GUIDE.md](USER_GUIDE.md). Data and document processing stay local. Only scheduled public job collection uses infrastructure. No new service or billing change.
- Baseline 196 and current 245 Node tests passed. All 20 Playwright scripts passed locally, including mobile save, approved handoffs, verification interruption, queue and tracker. See [TEST_REPORT.md](TEST_REPORT.md).
- Known issues include unconfirmed job data and provider delays. Remote OK replays passed but the source needs a fresh scheduled check. All direct submissions remain manual. Current blockers are live employer permissions, tenant sandboxes and native device validation.
- Release 3cafbeb deployed through Workers Builds (21ade3f5). Verified 14 live HTML routes, sitemap, real 404, CSP, published ZIP integrity, and 11 workspace views at 1440, 390 and 320 CSS pixels. Replayed the deployed website and extension against isolated portal fixtures. No posting or submission was sent to an employer.
- CI run 49520693039 exposed intermittent profile creation timing. Focus now moves when the editor mounts. The test observes the save confirmation before checking storage. Four focused runs passed on two local Chromium builds, along with the full static build and 245 checks.
- Next checks are the branch CI rerun, the next permitted Remote OK refresh, physical accessibility testing and authorized employer sandboxes.

## Phase 2 · Source health and eligibility

34 focused feed, employment, discovery and salary checks passed. Replaying two previously rejected Remote OK responses now validates 100 rows from each. Mixed-case source authorities are canonicalized. New manifests include source-level counts, attempt and success times and cached status. Existing releases retain their actual timestamps. Unknown Veeva hours and workplace are excluded by default and available via a labeled opt-in. The two Toronto SDET listings have no evidence of full-time remote terms. Next work covers the dashboard and personal workspace. No application server or extra collection run was introduced.

## Phase 4 · Candidate profile and Studio

Multi-profile selection and backup, contact review, multiple defaults and on-device PDF/DOCX workflows are available. Twelve profile and contact regressions, five Studio cases and the dedicated Chromium smoke checks passed. Generated suggestions still require factual review. The new pages will be connected through the workspace navigation.

## Phases 5 and 7 · Extension and human checks

Desktop 0.6.0 has a version check, an isolated bridge on Jobs and Autopilot, and a local verification queue. Three employer handoff fixtures and 94 of 94 synthetic field mappings passed. The separate interruption suite verified the toolbar badge, original-tab return and manual recheck. No live employer or unattended submission has been validated. General browser permission levels remain unchanged. Next up is queue and Tracker integration.

## Phase 6 · Local queue

Added opt-in scheduling, time zones, caps by employer, individually selected jobs, pause and stop, dry run and an activity log in the existing local queue. The targeted 28 checks passed. Isolated form testing remains mandatory. The browser must be visible for checks. A reload pauses operation until reviewed. Next task is complete queue and website regression after the workspace update.

## Phases 8 and 9 · Tracker and interview practice

Tracker retains source, method, pay, next action, receipt references, failures and local timeline entries. Existing backups remain supported. Focused Tracker and interview Chromium checks passed with synthetic data. Interview preparation includes 23 role options, STAR and timed practice, and follow-up messages. No external voice or AI service is involved. Dashboard activity reads records from the current browser only.

## Phase 3 · Workspace and discovery

All 11 destinations are wired into the sidebar and mobile menu. Local activity metrics, a configurable skill threshold, estimated matching, source-aware cards, saved searches, comparison, skipped jobs and queue actions passed the workspace browser test. The full job review uses the job description, distinct from indexed skill overlap. The next release gate is complete privacy and browser regression.

## Phase 7 · Optional reminders

Opt-in browser reminders give counts only. The website requires a visible tab and the extension uses a separate optional notifications grant. Permission denial, an unavailable desktop service, cancellation and removal were exercised. Native OS delivery still needs user-device verification.

## Connected Apply checkpoint

- Rebuilt the original de9891e in isolation. Its 196 tests passed. Type checking, the 206 updated Node tests, the static build and ZIP validation passed for the paired workflow. Controlled Lever, Greenhouse and Ashby examples completed contact review, both attachments, confirmation and Tracker reconciliation. Mobile fallback passed a separate phone-width check.
- Jobs now supports a page-only resume, explicit local default and resume-based contact suggestions. A paired extension can return a permitted public description to the initiating review, then accept its reviewed packet. Form approval and final employer submission remain separate.
- The original feed still reports Remote OK failures. Next work covers accurate source health, expanded workspace navigation, profiles, queue controls and complete regression. Live employer submission is outside the test scope. No spending or external AI.

## Current release

### December 15, 2026 · Direct employer jobs and desktop extension 0.5.0

- Completed the direct destination filter, portal selection, Canada shortcut, board escape, direct-first role searches, linked attribution, four scheduled adapters and a local description step when publishers supply only metadata. The extension can import a single supported public posting, optionally draft with one saved resume, show match evidence and return to the original tab. A retained ATS link restricts assisted filling to that employer and job. Workday forms stay manual. No silent submissions or new permissions.
- The pre-release replay used the deployed feed and four public responses. It produced 4,352 rows including 2,250 direct links, 153 in Canada and two Toronto Software Engineer in Test titles on Lever. Restoring the output passed. These are snapshot measurements. The original feed reported a Remote OK refresh failure. Live counts, availability and provider status can change.
- Local validation on Node 24 passed type checking, 196 automated tests, static generation, ZIP verification, ten Chromium website suites, three extension suites and paired Tracker reconciliation. Portal fixtures mapped 94 of 94 supported fields. The direct path test exercised mobile widths, private synthetic drafts, original destinations, approval, quiet network behavior, and a pending Tracker record. No real employer forms were submitted.
- Constraints and pending work include absent job descriptions in the daily compilations and Edmonton, restricted board links, unverified live form layouts, limited Workday geography and physical-device testing. A standalone capture stays in the extension. A matching web review is required to pair a receipt. The next step is verifying the refreshed production feed and paired archive, then testing more layouts in authorized environments. No additional infrastructure, external AI, account or payment was introduced.

### December 15, 2026 · Mobile Apply and external employer boards

- The Apply action stays in view during document review and names the board or recognized portal. Review first focuses the checkbox without granting approval. The applicant can download the documents, open a posting and return to a pending record. Optional desktop sharing is secondary. Reopen posting is available in a pending review and inside Tracker for a saved, unconfirmed review.
- The employer board directory below search has fixed links to Manulife, Hootsuite, Cohere and Waabi. The pre-release public snapshot had no direct ATS links among 213 Canadian and 2,102 worldwide listings. No employer feed permissions are on file. No posting was copied from those boards. A person can paste a public posting during One job or add a missing URL while reviewing. A new link revokes approval. Tracker now accepts up to 2,048 characters including the encoded URL.
- Local Node 24 checks passed. TypeScript, 173 unit and pipeline tests, the static build, all nine browser suites, the three extension suites and the paired ZIP test passed, including the rerun after correcting two tests for the collapsed extension panel. The controlled forms filled 94 supported fields and left 30 manual. Browser checks covered 320, 390, 600 and 1,366 pixel layouts, approval, duplicate prevention, private transfers and recovery. No live applications were sent.
- Remaining checks include physical iOS Safari and approved real employer forms. The next source task is verifying employer grants before adding direct feeds. External sign-ins and board restrictions still apply. No new infrastructure, billable services or extension privileges.

### December 15, 2026 · Round 3 application review

- Phase 12 QA follow-up. The PDF summary insertion bug reproduced with a wrapped first sentence after a years claim. Highlights now follow the complete section. Candidate ranking considers exact tools, project and domain terms, recency and outcomes. The letter opens with supported work where available. QA proposals use the posting’s subject. Similar postings can still share template language.
- The report and queue recognize E2E testing and combined test categories, separate examples from required tenure, and identify the supported choice in a group of alternatives. Summary skill labels avoid overlapping phrases. The first five changes have expandable evidence. Approval starts unchecked.
- The website and extension 0.4.2 hide opaque upload labels and version suffixes while preserving exact receipt keys. Tracker displays zero and missing scores separately. Prepare application and Continue queue describe the actions. Board warnings and a copy shortcut precede the handoff. All approved source links remain intact.
- Existing public snapshots are reindexed without advancing their verification dates. Replaying a cached snapshot removed the Varicent and Clariti mirrors. Hourly NearSource roles were explicitly full-time and lacked contract evidence. The schedule is labeled separately. Desktop job descriptions load on selection without saving an unrequested visit. Long location lists collapse with access to the full text.
- Local verification passed on Node 24. TypeScript, 171 unit and pipeline tests, static build and ZIP verification, nine Chromium site suites, three extension suites and the delayed paired ZIP test passed. The six controlled fixtures filled 94 supported fields and left 30 manual fields untouched. The production dependency audit reported zero vulnerabilities. The new test covers a synthetic wrapped PDF, DOCX text and a saved Tracker copy. No real employer was contacted. The original candidate file was unavailable and no personal details are included. Existing reviewed records are preserved, so generate a new draft to see these changes.
- The next step is to check the updated Worker and extension pairing. The last observed source run reported a Remote OK failure. Employer form access after a board sign-in and live submission remain outside the controlled testing scope. Keep source permissions, local data boundaries, review gates and cost controls in place.

### December 14, 2026 (Toronto) · Preview build configuration

Added the empty Wrangler preview configuration required by the additional preview job for this branch. The static directory, production pairing, feed handling and branch checks are unchanged. A regression test checks that the block stays present and has no bindings. Updated the checkout and setup-node actions to Node 24 versions.

The local Node 22 executable did not accept the test isolation flag. With the same Node 24 major as the hosted workflow, `npm run pages:build` passed type checking, 147 tests, extension verification and the static site budget (313 files). Verify the hosted builds and the public Worker after push.

### December 15, 2026 · Slow Tracker connections

The Worker served the TechVisual release `13ff169` and GitHub verification passed. The second Workers check failed again. On live assets, a synthetic receipt could arrive before the Tracker script if the toolbar opened immediately after navigation. The approved record correctly stayed pending, but a second transfer was needed. Extension 0.4.1 now waits up to eight seconds for a data-free readiness response on the exact paired origin. No receipts or submissions are retried. If loading times out, the user can reopen the toolbar or import the local outcome. The paired test now withholds the Tracker script until the toolbar is open.

Local typecheck, all 147 tests, production build, the delayed paired ZIP, all six synthetic forms, Tracker views, backup and privacy tests passed. The next check is to repeat the original timing test on published assets. Employer sandbox validation, provider rights and the secondary build configuration remain open.

### December 15, 2026 · Public release check and TechVisual lessons

The existing `job-agent` Worker published `4cafb48`. GitHub verification passed. Cloudflare also emitted a failed secondary build for the same commit. Production GET checks verified a real 404, the privacy headers, application and tracker routes, support pages, sitemap and extension 0.4.0 checksum. The Canadian results matched the replay counts below. A synthetic browser test against those assets prepared a private 53% example, generated a PDF and saved the manual pack without a cookie, POST or employer interaction.

The owner supplied the separate TechVisual site. Verified 42 fixed destinations against its published navigation and spot-checked four page titles. The follow-up shows up to five relevant lesson or roadmap links per report, prioritizing requirements with no supporting evidence. No query strings, applicant data, redirects, automated requests or embedded resources are needed. Chromium review tests verify the link, absence for matched skills, no-referrer behavior and no automatic contact. Nothing in the TechVisual or Toolkit projects changed.

### December 15, 2026 · Reviewed applications and verified handoffs

- Current phase covers the four application milestones in the existing production branch. Production remains review-first. No real applications are submitted by these tests.
- Trust core delivers scored requirements with quoted evidence, a line-linked comparison, reordered work examples, editable letters and three single-column PDF and DOCX templates. Added import errors, five support pages and a verifiable extension download.
- Reviewed Apply delivers local answers, a versioned transfer, optional explicit answer inclusion, approved document snapshots, confirmation binding and safe fallbacks. The website and extension store separate local copies. Browser storage limits can block saves. A failed save prevents a tracked handoff.
- Scheduled preparation delivers hourly visible-tab checks, time windows, optional local count notifications, company and phrase preferences, a 70% default threshold, interview pause, a five-per-day default and a maximum of 50. Scans stop after three attempts. Reviewed drafts can be inspected during a pause. No real destination can opt out of final review.
- Discovery delivers typo suggestions, deduplication, workplace evidence, salary intervals, experience, company, language, permit, bilingual and LMIA filters. Only distinct eligible collections get indexed city or role pages. A local replay of the deployed 02:26 UTC snapshot retained that time and found 214 Canadian listings, 24 SDET matches and 22 full-time SDET matches. This is a point-in-time observation.
- Local evidence includes TypeScript, 147 unit and pipeline tests, a static build of 313 files with a 1,271,915-byte largest asset, and zero production dependency audit findings. All six template/format combinations preserved multipage French text in round-trip checks. The browser suites use synthetic applicant markers and controlled employer pages. The packaged ZIP completed the paired website → form → submit → receipt → Tracker flow with no external requests. Controlled portal tests mapped 94 of 94 supported controls across six fixtures, with 30 manual fields untouched. First three fixtures accounted for 46 of the 94.
- Accessibility checks found a hidden update label and lost keyboard focus. Both were fixed. The subsequent 24 automated axe scans passed. A four-tab reset test caught stale in-memory data and now checks storage, dialogs, keyboard focus and simulated history restoration. The Jobs history check preserves search filters. Firefox and Linux WebKit passed mobile-width search, TXT import, approval, file download, Tracker and deletion checks. The isolated loopback Firefox process needed its content sandbox disabled. Physical mobile, Safari, Edge, screen readers, a real local model and live employer workflows remain unverified.
- Architecture remains static with independent active-tab and website decisions, a bounded public collector and no new paid services. The QA-only opt-in simulation never dispatches a real application. Privacy, queue limits and retry boundaries are described in AUTOPILOT_ARCHITECTURE.md.
- Open limitations include provider delays, missed scheduled runs, duplicate Workers checks, occasional third-party form changes and pending first-party board redistribution rights. Direct Greenhouse, Lever and Ashby collection remains disabled without grants. No supported Workday feed, production automatic submission, employer account creation, credential vault, cloud notification or arbitrary FX conversion. The owner supplied the TechVisual Fresher Roadmaps URL. Static topic links use its advertised paths and no applicant-specific parameters. Next steps are to verify a permitted employer sandbox, obtain a first-party publication grant and validate the live receipt format with that employer.


### December 15, 2026 · End-to-end report and Full-time search

- Fixed employment filter loss on alternate result actions. All suggestions start with the same eligibility checks. The filter stays visible and a source detail that contradicts the compact entry is removed. Clear filters keeps the typed query and country. Hourly pay is separate from agreement type.
- Improved cross-board duplicate checks, text decoding, single-value pay and conservative treatment of suspect currency. Local replay of 560 distinct cached detail rows removed just the duplicate Director, Production Engineering. The Tokyo currency case was verified with fixtures only.
- The review queue and single-job flow now use evidence for skills, years, credentials and education. Mandatory gaps and sparse descriptions limit estimated scores. Standard drafts reflow probable PDF wraps, rank same-role examples and use resume facts in the summary and letter. The two DOCX previews and exports share layout rules. Optional installed-model selection only returns indexes. No paid service or additional infrastructure.
- Review shows the source version, changes, working previews, job board handoff and sharing expiry. Tracker receives the estimate including zero. An explicit action can repair a matching early-stage blank entry. Extension 0.3.1 rejects a visible packet. Personal data and first-party-only listings are excluded from the repository.
- Local results on Node 24 and Chromium: typecheck, 110 automated unit and pipeline tests, static build (198 files, largest 1,271,915 bytes), five browser suites, two unpacked extension suites and paired ZIP smoke passed. Synthetic review covered 320, 390, 600 and 1366 px, missing certification and years, local model stubs, zero scores, approval revocation and network checks. LibreOffice rendered the two-page synthetic resume and one-page letter. No real application was sent.
- Defects and blockers still under investigation include missed GitHub schedule runs and a redundant failed Workers check after a successful build. The last public refresh before this release was December 14 at 09:07 UTC. Refreshes are best effort. No schedule, billing or hosting changes were made. Current sources require attributed listing links. The applicant submits and verifies the outcome.
- Next verify publication, monitor the next scheduled refresh and reconcile duplicate build checks. Physical Safari and mobile, employer-specific testing, Microsoft Word, and real installed-model ranking quality remain open. Keep the queue local and approval-gated.

### December 13, 2026 · Canadian SDET coverage and Any time

- The previous two-page Canadian index contained all 61 source rows and no SDET titles. A separate defect allowed a custom cutoff to remain active under Any time. Jobs and Auto Apply now display Custom date for that state and clear it when another range is chosen.
- Added two first-party sources to the scheduled build following the permissions in JOB_SOURCES.md. The browser still searches the full country index locally. Expanded French titles and location matching. No third-party catalog data goes into Git, structured data or a syndication service.
- A local replay of the permitted responses with the existing baseline produced 105 Canadian listings, 24 direct SDET matches for Any time, 22 for 30 days and one for 7 days. No Canadian SDET matched the 1- or 3-day windows. The official individual Himalayas status endpoint returned open for all 24 IDs during this check. These counts are specific to that snapshot.
- Local typecheck, static build, all 76 tests, browser tests for Jobs, feed recovery, Tracker and Auto Apply, unpacked extension, document preparation and paired ZIP passed. The extension smoke test now waits for the opt-in posting import to finish before closing its popup. Verified query, dates, source links and last result against the local combined index at 320, 390 and 1360 pixels. No employer received a test application.
- Remaining limits include cached and delayed source data, unknown early closures, incomplete employer coverage and physical device testing. Neither provider offers comprehensive Canadian hybrid or on-site coverage here. Verify the new Worker release and scheduled updates against the published index.

### December 13, 2026 · SDET search correction

- Reproduced the Canadian Explore defect against the 19:19 UTC public snapshot. Two unrelated engineering listings were offered because of testing terms in their descriptions. Explore also changed the query. This supersedes the earlier Canadian search behavior described below.
- SDET and equivalent English and French titles qualify directly. An optional QA view keeps the original query, filters and direct count separate. It leaves Auto Apply preferences intact. The ADET spelling suggestion needs a click. Fixed Canadian links and the single-posting Apply flow cover jobs found elsewhere without importing private searches.
- Local TypeScript, 66 unit and pipeline tests, static build, Chromium website and feed recovery tests, Tracker, Auto Apply, unpacked extension, document preparation and the paired ZIP passed. Checked layout and query preservation at 320, 390 and 1360 pixels. Controlled fixtures covered incidental mentions and genuine bilingual title patterns. No real applications were sent.
- Coverage remains limited to permitted feeds. None of the four employers appeared in the 709-row snapshot examined. Canadian on-site coverage, additional employer permissions and physical iOS verification remain outstanding.

### December 13, 2026 · Local Auto Apply

- Researched 13 products in [Auto Apply research](AUTO_APPLY_RESEARCH.md). Added a Jobs shortcut and a second Apply mode while preserving the three main destinations. Role, country, date and detailed preferences pass through session storage.
- A browser worker ranks eligible jobs and creates 1–10 draft pairs. Reviewers can compare posting and resume evidence, check unverified terms, pause, resume, skip or clear. Refreshes recheck public availability, and local storage carries only queue identifiers, saved resume references and preferences for this workflow. Opening a reviewed posting records Ready for review. Applicants can record their own receipt or uncertainty separately.
- Extension 0.3.0 adds one-time approval for permitted employer origins, field and file review, a local claim before filling and explicit outcomes. Confirmed, pending and uncertain reviews prevent repeat fills. There is no extension submission command.
- Local TypeScript, production build, 64 unit/pipeline tests, Jobs/Apply/Tracker browser tests, public feed recovery, controlled queue tests, unpacked Chromium tests and paired ZIP checks passed. The queue test covers synthetic markers, offline refresh, interrupted sessions, edits revoking approval, concurrent tracker changes, skip and isolated posting navigation. Checked Jobs → Auto Apply → review at 320, 390, 768 and 1360 pixels. No employer received a test application.
- Outstanding limitations include source availability, partial ranking on large feeds, physical browser testing and employer-specific permission and validation. No device-off personal applications, server-side MCP or third-party inference. Only public collection operates independently of the user’s device.

### Three-section website

- Jobs opens directly at the root and on country pages. Search, role, date and country stay visible. Saved jobs, detailed filters, source checks and tracking are in context.
- Apply accepts a listing or pasted description. Local resumes, draft review, matching and optional desktop assistance are in this flow. Tracker supports list, board, calendar and private backups. The site keeps existing local storage keys. Download or clear site data from the footer.
- Tracking never submits an application or advances an existing record. New records start at Saved, Preparing application or Ready for review. The applicant submits on the employer’s site.
- Local production build, TypeScript and 53 automated tests passed. Chromium tests passed for search, feed recovery, PDF and DOCX import, reviewed drafts, one-click tracking, duplicate prevention, tracker edits, backup and restoration, data deletion, unpacked extension and paired ZIP. Synthetic privacy checks passed. Rechecked layouts at 320, 390, 768 and 1360 pixels. Fixed narrow-screen wrapping of tracker buttons and job actions.
- Source permissions still limit coverage to supported remote boards. There is no guaranteed real-time listing coverage. Full physical device and employer-specific checks remain outstanding.

## Earlier implementation history

- Audited existing main and the remote multi-tenant branch. Preserved baseline commit `0da096f` as `backup/pre-careerkit` and created `careerkit/migration`.
- Built a static account-free local-first site, scheduled public data scripts, and an independent unpacked Chromium extension.
- Verified the first snapshot of 115 listings from Remotive (15) and Remote OK (100), since expanded as recorded below. Dynamic country pages, on-demand regional search indexes, local filters, saved and recently viewed jobs, sponsorship rules, timestamps, and job/profile file handoffs are implemented.
- Added local resume imports, editing, print/PDF, DOCX and text exports, versioning, comparisons, estimated matching, application templates, career profile, tracker, interview practice, optional browser-managed feedback, and salary tools using England's published 2026–27 tax rates.
- Added extension permission and origin checks, prefill review, local queue controls, session limits, approved resume selection, and user-confirmed outcome handling.

## Earlier test results

- Original Job Agent tests from the pre-migration checkout: 52 passed, 9 failed, 6 skipped. The old suite reported missing Playwright browser binaries and the old application submission end-to-end paths did not pass.
- CareerKit: 13 unit/pipeline checks and TypeScript passed. Production build passed.
- Focused Chromium smoke passed for jobs, local save, mobile width, resume analysis, PDF and DOCX imports, tracker persistence, salary estimate, country dropdown mapping on a controlled form, compact-index search beyond page one, local profile persistence, and synthetic network markers.
- Actual unpacked Chromium extension smoke passed for local profile, exact-origin controls, pause/resume, skip/requeue, storage persistence, controlled review, session limits, approved resume download, unverified outcome export and unauthorized scan blocking.
- npm audit initially flagged a high-severity PDF.js advisory. Upgraded to the patched PDF.js release line and verified zero vulnerabilities in the full audit at the time of the check.

## Pending tasks and defects

The mobile layout is tested using Chromium viewports. Physical iOS, Safari and Edge verification remain pending. Employer-specific autofill and submission confirmation are unverified. No known critical defects in the tested three-section paths.

## Architecture decisions and blockers

The site stays static. No additional paid services, authentication, cloud storage or application backend. Live employer validation depends on permission. New listing integrations require commercial reuse rights.

## Next implementation task

Monitor source status and release freshness on the deployed Worker. Evaluate Canadian hybrid and on-site feeds with commercial redistribution permissions. Repeat the date-reset flow on physical iOS and continue controlled checks with authorized employer forms.

## Polar QA follow-up

The December 4 Polar run reported 33 passed, 5 failed, 11 blocked, and 1 not run. Follow-up corrected source encoding without changing the snapshot timestamp, mobile tracker layout, backup URL validation, draft punctuation, pay conversion feedback, and resume import and version UX. The tracker consumes the job handoff once and has duplicate regression coverage through its validation paths. The reported search term `pAyThOn` is misspelled. The regression test confirms that `pYtHoN` matches case-insensitively. Fifteen automated checks, TypeScript, the build and focused Chromium checks passed. Polar's extension and production-header constraints still apply to its own environment.

## Polar regression follow-up

Polar confirmed nine earlier fixes, withdrew the search report, and found remaining encoding, local storage recovery, accessibility, and presentation issues. CareerKit now filters malformed stored entries without clearing the original storage on read. The skip link moves keyboard focus to main content, navigation targets are larger, and the board stacks on narrow screens. Job excerpts are labeled, the remaining sponsorship encoding artifact is corrected, and the static build includes a favicon and branded 404 page. Hosting configuration revalidates HTML and caches versioned assets. Canonical URLs and the sitemap still require a configured production origin. Sixteen automated checks, TypeScript, the static build, and Chromium smoke passed, including storage recovery, keyboard skip navigation, and PDF import under the preview CSP. Production-host header, physical-device, and Polar extension checks remain open.

Polar's round-two retest confirmed the earlier storage, accessibility, encoding, and mobile fixes. Its remaining excerpt defect came from older descriptions that had already been truncated before encoding repair shortened them. Restored the truncation flag from the original snapshot. Tracker restore now identifies the invalid record and field when possible. Chromium verified the Applied Scientist excerpt and a hand-built HTTPS backup containing an empty score. TypeScript, all 16 automated checks, and the static build passed. The production host's 404 routing remains unverified.

Polar round three confirmed the excerpt fix and found no release blockers in the scenarios exercised. Added the Freelance filter, resume heading guidance, four-digit tracker date validation, and larger or higher-contrast controls. The packaged loopback preview now serves the branded page with HTTP 404 for unknown URLs and disables HTTP caching. Verified those responses directly, and Chromium exercised both freelance listings and invalid imported dates. TypeScript, 16 automated tests, and the static build passed. A hand-built HTTPS backup with a blank score passed in prior Chromium testing. Polar did not supply the rejected file, so its generic failure remains unconfirmed. Production host behavior remains outside local QA.

Follow-up on the port 3003 review styled the HTTP 404, enlarged the homepage writing-tools link, limited tracker dates to 1900–2100, and accepted blank, null, or numeric match scores in tracker backups. The packaged preview now sends the global security policy from the build. Chromium verified those responses and printed a 105-line resume to a multi-page PDF, then reimported it and checked the final line and absence of editor controls. The same run covered DOCX, resume version persistence, profile backup and restore, salary, interview and writing tools, country pages, the freelance filter, and recovery after blocking the search index. TypeScript, the build and 16 automated tests passed. The native print dialog and live production-host headers remain unverified.


## December 13, 2026 — job discovery and reviewed applications

- Published the dedicated Git branch `careerkit/migration` to the existing GitHub repository. CI passed at `d7d6458`. The default and Toolkit branches were left unchanged.
- Collected 612 public listings at 17:58 UTC on December 13. Jobicy supplied 500, Remote OK 100 and Remotive 12. At collection time 269 had posting timestamps in the prior 24 hours. Coverage is remote-only and time-limited. There were no positive sponsorship matches.
- Added 22 role groups, rolling 24-hour, 3-day, 7-day and 30-day filters, verified annual salary filtering, expiry handling, visible source links, full regional search on filtering and optional refresh of active pages when a newer static manifest appears.
- Apply now prepares editable, single-column DOCX resume and cover letter drafts in the browser from the session original, job description and existing evidence. Approval resets on edit. The paired website offers a 60-second handoff with a separate confirmation in the popup. JSON files remain available for other origins. In the extension, an applicant can instead select public text from an approved job page or paste a description. Standard visible contact, professional link, resume and cover-letter controls were tested on controlled fixtures. Employer submission stays manual.
- Actual local results were 34 automated checks, TypeScript, the Pages build, Chromium website tests, both unpacked extension suites and a separate actual packaged ZIP handoff test, all passing. Synthetic data checks found no external transfer. npm audit found zero vulnerabilities. The test harness was corrected to read a responsive status and locate a populated textarea by accessible name.
- Cloudflare showed an error during login and a subsequent dashboard check returned the sign-in page. No authenticated release, live headers, deployed feed scheduler or real employer submission has been verified. No domains, paid services or Chrome Web Store publication. See [Deployment](DEPLOYMENT.md) for the free-tier setup and [Known limitations](KNOWN_LIMITATIONS.md) for open coverage.
- GitHub run 49145570899 passed the build, unit, browser and unpacked extension steps, then exposed a race when checking the paired ZIP. Both extension tests now wait for the visible document state before reading session storage. The unpacked suites and four consecutive packaged handoffs passed locally after the change.

## December 13 — Cloudflare Workers build

The supplied Cloudflare log failed at npm's missing pages:build script. The script exists in careerkit/migration and is absent on main. The dashboard must use the release branch and repository root. The previous CI run 49145941227 passed after the paired test fix.

Added static-only Workers configuration for job-agent and checked the release branch and optional extension pairing on both Cloudflare platforms. A local Worker-mode build passed TypeScript and 37 tests. Wrangler 4.173.1 dry-run succeeded. Wrangler's local server returned the expected home, Canadian jobs, extension page, ZIP, feed and custom 404 status with security headers. Chromium loaded jobs and produced drafts with synthetic input. Public deployment, exact extension pairing and scheduled refresh are still unverified. The existing Pages hook cannot publish to Workers.

### Production branch correction

GitHub Actions run 49150093783 passed at `5ffefe0`. Cloudflare built that commit successfully but failed during `npx wrangler preview` with the production branch still set to `main`. A clean checkout using the host's Node 24.22.1 and npm 10.9.2 passed the static build, all 37 tests and Wrangler's packaging check. The owner reported correcting branch control. Check the new push for the production deploy command and verify the resulting public URL before marking the release live.

### Hosted release verification

Cloudflare Workers Builds and GitHub Actions both passed at `aae28d4`. Verified HTTPS 200 for the public homepage, jobs and Canada routes, manifest, extension page and ZIP. The missing-route test returned the custom HTTP 404. CSP, no-referrer, permissions and nosniff headers were present. The public feed reported December 13, 17:58 UTC. The initial release lacked a sitemap and a paired origin.

The follow-up sets the verified production origin on dedicated Workers builds only. The updated production-mode build passed TypeScript, 38 tests and Wrangler's dry run. A local Chromium test at the production origin using intercepted local assets verified document handoff with separate approval. Live Chromium verification in this environment requires a TLS-validating transport because the bundled browser did not trust the environment's certificate authority. Scheduled refresh and real portal compatibility remain pending.

## December 13, 2026 — job freshness and coverage

Phase 2 production follow-up within Phase 12. The live Worker initially served 612 remote listings from three sources with no recurring build trigger. Added attributed We Work Remotely RSS, expanded the bounded Jobicy cursor window, improved role matching and corrected local calendar cutoffs. The new baseline contains 709 unique remote jobs, latest posting 18:34 UTC, with individual verification times and 97 additional jobs after deduplication. Added scheduled build requests, independent provider cooldowns, outage recovery and a visible source status. The production target is one pass about every two hours. Providers can delay or limit publication. This is periodic coverage of supported remote feeds.

Local TypeScript, 49 automated checks, production build, Chromium web and update tests, unpacked extension tests, document preparation and paired ZIP tests passed. An isolated restore of all 16 worldwide pages from the prior public release reproduced every page and regional index byte for byte. No applications submitted. Next verify the Worker deployment, default-branch scheduler and subsequent live collection. Pending risks include external scheduling delays, account-level quota visibility, provider availability and limited coverage of local and non-remote roles.

### December 13 — Canadian SDET search

Verified the prior four-source production deployment at `a0181b8`. GitHub registered the default-branch schedule at `5ae0656`. Run 49153743327 succeeded and skipped a redundant build because the published snapshot was recent. Verification of a scheduled update when due remains open.

Reproduced the reported zero-result Canada search at a 390-pixel viewport against the live assets. The 19:19 UTC snapshot contains 61 Canada listings. None has a dedicated SDET or software QA title. Seven QA titles appear globally, with geographic restrictions or unconfirmed eligibility. Added SDET abbreviation and expanded title matching, a visible mobile count, and explicit options to search related jobs locally, search QA globally or view the original regional feed. Related search uses a short source phrase in the compact index. A mention never changes a job title, country, eligibility or match score. Rebuilt only derived indexes, preserving the original listing dates and verification timestamps.

TypeScript, 51 automated checks, static build, Chromium website, feed recovery, extension, document preparation and paired ZIP tests passed. Local mobile checks verified two related Canadian jobs with quoted testing terms and the seven global QA roles. The search stayed local. Canadian source coverage and physical iOS testing remain open. Next verify the production mobile flow and evaluate more Canadian sources with commercial redistribution rights.
