# AspirantsForYou · Application verification

## 0.6.79 · Local verification

The base was `ce5873d` on `careerkit/migration`. Tests used the existing local dependencies, Node 24.22.3, isolated build directories and Chromium. No live employer, applicant, job-board feed, mailbox, paid service, production credential, push or deployment was used. The website and extension point to an offline test setup in these checks.

### Applicant outcomes

| Check | Observed locally | Boundary |
| --- | --- | --- |
| Match and drafts | Apply showed the previous Tracker estimate, including a real saved zero. Recalculating left it alone until explicit confirmation. Conflicting records, concurrent edits and previous deliveries blocked replacements. | A match is an estimate from supplied text. No job-volume claim. |
| Documents | In an extra synthetic check, 20 QA descriptions scored. Off, Honest and Aggressive produced 60 resume and letter pairs. Honest and Aggressive differed for all 20 intentionally reorderable samples. The evidence and claim checks found no unsupported output or injected employer/tenure claim. | This is a controlled corpus, not 20 live postings. It does not establish correctness for arbitrary resumes or guarantee a change when the original already fits. |
| Screening | A pasted Playwright question returned an editable answer with the source line. A combined question about Playwright and sponsorship required the user. Unsupported, personal and legal answers were left for review. | A suggestion does not submit or save an answer. |
| Apply and Tracker | Both a Jobs card and a pasted Lever link reached the simulated employer review. Tests checked consent, documents, processing changes, a lost response, delayed and incorrect receipts, manual fallback, throttling, blocked storage and concurrent records. The public URL and its intake could not produce two Tracker applications or share receipt display. | Only the controlled adapter returned receipts. Unconfirmed outcomes stay unverified. The public release has no employer enabled. |
| Source timing | A Remote OK timestamp 30 seconds after collection began and two seconds before receipt passed. A timestamp one second after receipt was rejected. | The historical outage cause and current source health remain unverified. |
| Inbox and follow-up | An unread recruiter message led to the linked job. The sender was hidden from follow-up suggestions until the message was opened. Selecting the name updated a local draft only. Links omitted the applicant and sender names. | A display name can be false. The user must verify it. No live inbox sync or hiring-manager lookup. |

### Verification details

- Typecheck, build and 857 Node tests passed with no failures, skips or cancellations. Static release checks ran separately.
- All 44 browser workflows passed across the local runs. The complete website suite (29 scripts), extension suite (8) and offline simulation (1) each exited successfully. The six paired and submission workflows passed across the initial run and the corrected final workflow described below.
- These are cumulative results. The long website run used an earlier local snapshot. The affected Apply, review, Tracker, Inbox, follow-up and employer scenarios were checked separately as changes landed. The final source was typechecked, built and ran all Node tests, the static audit and fresh follow-up, Inbox and Tracker checks. The recruiter shortcut returned to both sample messages when the general Inbox reopened. The complete website run took approximately 17 minutes here while other checks were running. Hosted CI timing was not measured.
- Chromium checks for the screening draft and manual question recorded zero horizontal overflow at 320 and 1366 pixels in dark mode and 390 and 1280 in light mode. No outbound or non-GET requests were observed in that check. The touch test checked 2,327 targets with no issues. The offline Auto Apply fixture used no outside request or saved data. It is a simulation only.

The controlled form matrix checked 119/119 fields on 11 Greenhouse forms, 108/108 on 11 Ashby forms and 75/75 on 11 Lever forms. The extension suite separately mapped 94/94 supported fields across six synthetic portal layouts. Each layout left five manual fields untouched. These numbers apply to those fixtures only.

Early runs exposed issues during development.

- TypeScript reported `TS18046: 'comparison.update' is of type 'unknown'`. The optional callback now has an explicit type and a guard.
- The queue test timed out waiting for `/already in Tracker/`. The final guard now explains the hold. The existing check passed unchanged.
- A concurrent fixture occupied the preview port. The failure was `SyntaxError: Unexpected token '<', "<title>Site</title>" is not valid JSON`. The website run was isolated from that competing server.
- The first five paired workflows passed. The final workflow timed out waiting for Apply on a synthetic Lever card. Its mirror used an unsupported feed label and expected detail text on a collapsed card. The corrected fixture uses an existing allowed source and visible review behavior. Rerunning `node scripts/partner-export-smoke.mjs` passed the 19 single-submission scenarios, website-only form checks and extracted extension handoff. The paired result combines runs.

### Release boundary

The static audit covered 356 files and a locally paired extension. It found zero published employer intakes, zero website grants, zero matching employers, no configured Outlook integration and no audit failures. No public delivery, inbox alert delivery, identity verification, provider uptime or remote CI is established by these runs. Follow [the pilot requirements](PILOT_READINESS.md) before activating any provider.

## 0.6.78 · Local verification

Branch `careerkit/migration`, based on local `1ffbdf0` over `f2fc868`. The new code is local only. No people lookup, job submission, live sign-in, mailbox read, email, push, deployment, paid call or background send. Simulated responses cannot establish provider or employer delivery.

### What passed

- Node 24.22.3 with the existing npm lock and dependency tree. Type check, production-mode static build for loopback extension pairing and extension ZIP verification passed.
- 844 Node tests passed with no failures, cancellations or skips. Includes authorization, idempotency, rate-limit handling, employer pagination, exact company and role matching, one-time consent, inbox import and protected exports.
- 44 browser workflows passed in the local runner. All 29 website scripts, eight extension scripts, six paired and submission scripts, and one isolated offline simulation completed successfully. The simulation covered saved search, review, pause, 7-day and 48-hour windows, answers and human checks.
- Extension checks passed in Chromium on synthetic forms. All 94 supported fields in the portal matrix were mapped correctly. The separate paired suite passed including the controlled form matrix (Greenhouse 119/119, Ashby 108/108, Lever 75/75), ZIP approval, expiry, held attempts, mock receipt recovery and duplicate prevention. These counts cover specific test forms only.
- Eight isolated screenshots outside Git cover Tracker follow-up and encrypted Profile backups at 320 and 1366 pixels in dark mode and 390 and 1280 pixels in light mode. No horizontal overflow or requests outside the offline fixture.
- The static audit inspected 356 files and reported zero public website submission grants, zero matching employers and Outlook off. The extension in this build is paired with loopback. Local tree SHA-256 `db45112dc1fdf2a757ca810f3c83539ddd95e3123bb609f7d38b1061265788d2`.

### Issues found during verification

The first TypeScript check flagged a possibly undefined index entry. The code now explicitly checks it before reading other fields. A new ranking test caught alphabetical tie-breaking and the ranking now preserves source order within a group. The static auditor rejected previously shipped notification and install assets. It now requires those four exact files and verifies their contents against the checked-in originals. Tests reject substituted assets.

An intermediate test run hit `spawnSync git EPERM` while enumerating tracked files for the safety check. The existing compatible runner passed all four safety checks and the final full suite with the safety test intact.

### Release gates

Real validation still requires approved employer and mail sandboxes. The server-side profile and hiring-team pilots lack live identity, storage and provider bindings. Protected exports are portable, while ordinary local storage and JSON exports remain unencrypted. Monid use requires a commercial-use and retention check, a hard budget enforced before execution and explicit per-request consent. The public review queue cannot send unattended applications. See PILOT_READINESS.md for all activation gates.

## 0.6.77 · Applicant QA · January 2, 2027 UTC

Local candidate based on f2fc868. No deployment, employer interaction, owner session or real messages. Browser and submission checks used disposable profiles and controlled forms. Screenshots and applicant fixtures are excluded from the repository.

**Production observation.** In Chromium, the public website returned 169 results for QA Automation Engineer in Canada, including 128 links marked as missing descriptions. Both 1366 × 900 and 390 × 844 returned one direct result with QA, remote and full-time. Public posting imports returned a Greenhouse description of 5,769 characters and an Ashby description of 8,858. The site ZIP was loaded on a controlled synthetic form. Fields and attachments were checked without a submit. External public reads used a certificate-verified GET relay after native Chromium TLS failed in this runner, so timing and normal browser connectivity are unverified.

**Comparison.** Replaying the same snapshot with the direct filters returned 118 results including unconfirmed terms. Strict mode returned one. A short description scoring 79% on production is unscored locally. In independent fixtures, wrapped “5+ years in test automation” stayed together, SQL data validation counted and a manager's achievement was excluded from first-person answers. Clearing the URL cleared imported text and preserved the manually entered company even when the values matched. Confirmed the Lever fallback and follow-up cards. The first resume step focused the upload control group. Checked light and dark views at both widths. No horizontal document overflow in the sampled views.

**Documents.** Nine public-site combinations of three roles and three tailoring modes with a synthetic resume. The Off text survived PDF, TXT and DOCX import. No unsupported additions were seen in that sample. Editing the letter revoked approval. An Applied record prevented a repeat attempt. One resume PDF had one page and two links. The DOCX had two hyperlink relationships. No Word visual test. In separate local checks on each build, 20 public QA postings (12 Greenhouse, eight Ashby) × three modes gave 60/60 Off-preservation and title/company checks. The sample includes similar titles and one non-software QA role. Listing visibility is not independent employer confirmation.

**Engineering checks.** Node 24.22.3, npm 11.19.1. Baseline npm ci, typecheck, 822/822 Node tests and static build passed. On the unchanged checkout 29/29 main browser workflows and 8/8 extension workflows passed on rerun. The supplementary baseline paired command reached the export smoke then stopped on a canceled download. Its full rerun is on the candidate only. Candidate typecheck, 831/831 Node tests, static build (356 files), 8/8 extension workflows (94/94 supported mappings on the six portal fixtures) and offline simulation passed. The final npm run test:browser passed 29/29 workflows and npm run test:paired passed 6/6, including the submission fixtures. This totals 44/44 workflows with the extension suite and simulation. The browser run checked 2,402 touch targets with no flagged issues. Vite warned about chunks over 500 kB. The largest emitted asset was 1,271,915 bytes.

**Retries.** Baseline download.path errors occurred on browser, extension and supplementary paired runs. An isolated writable scratch HOME and temporary path resolved the main reruns. A local JSX delimiter error and extension display-label assertion were fixed. A controlled Workday transition timed out while the record stayed queued. The fixture now synchronizes its next single alarm with the previous job's lock release. No retry of a submission or weakening of assertions. Initial concurrent retries also shared local ports 4173 and 4197, with other runs and timed out. Both timeouts passed when the conflicting runners were separated. A separate notification check failed once with “No alert was shown” and passed on the final unchanged full browser run. The cause of that intermittent failure was not isolated. The final browser command took about 13 minutes in this runner. No hosted CI or performance guarantee.

**Limitations.** The current public experience remains manual at submission. No real submission, message, mailbox, manager identity or owner-only delivery was verified. No licensed inventory or provider recovery claim. Wait for a permitted scheduled source refresh. No bypass, hidden activation or new permission.

## 0.6.76 · January 2, 2027 UTC

822/822 Node tests, type check, build and all 44 browser suites passed.

- The AI testing agents posting from the QA report, with two versions of one real resume: the estimate moved from 62% and 56% to 78%. The "is wrong." row is gone, and the 5+ years and data validation rows quote the resume.
- The public Greenhouse and Ashby addresses each returned one open posting's title, company and description.
- No employer form was opened or sent for this release.

## 0.6.75 · January 1, 2027 UTC

817/817 Node tests, type check, build and all 44 browser suites passed.

- The Staff Planner posting from the QA report, with one real resume: the letter now names code review, unit testing and Python, and holds no general advice. Code review counts as supported, and no requirement label is cut off.
- 20 open Canadian testing jobs: Honest and Aggressive resumes still differ on 16 and letters on 20. No tailored resume holds a word that is not in the original.
- No employer form was opened or sent for this release.

## 0.6.74 · January 1, 2027 UTC

813/813 Node tests, type check, build and all 44 browser suites passed.

- 20 open Canadian testing jobs from the live feed, one real resume, all three modes. Honest and Aggressive resumes differ on 16 of 20 (14 of 20 before). Their letters differ on 20 of 20 (0 before). The extra keyword line appears on 0 of 20 (13 before). No tailored resume holds a word that is not in the original.
- The Novara posting from the QA report was one of the 20. Both the resume and the letter differ there now.
- Exported PDF: the written-out LinkedIn and GitHub addresses are working links.
- Browser check: with an Applied record from another site's link, the employer form cannot be opened after the review is confirmed. A Saved record does not block it.
- No employer form was opened or sent for this release.

## 0.6.73 · January 1, 2027 UTC

807/807 Node tests, type check, build and all 44 browser suites passed.

- Public question lists of 314 open Canadian Greenhouse postings, 3,486 required questions. With made-up approved facts and no saved answers, 1,361 stay for the applicant. Version 0.6.72 left 1,446 on the same lists. Forms with nothing left went from 29 to 33. An address accounts for part of the change.
- Each newly answered wording was read one by one. All matched the approved fact.
- 33 made-up forms, three of them in French: all 302 required fields held the approved value. Nothing was sent.
- No real employer form was opened or sent for this release.

## 0.6.72 · January 1, 2027 UTC

805/805 Node tests, type check, build and all 44 browser suites passed. Two suites are new: 33 made-up employer forms, and hostile text in saved records and links.

- 30 made-up Greenhouse, Ashby and Lever forms: all 268 required fields held the approved value. Three more forms with an unanswered question stopped. Nothing was sent.
- 50 applications in a day with a made-up employer and clock: each was sent once, and the next was refused.
- 30 made-up emails: 21 of 22 labels were right. No real mailbox was read.
- The new company limit first broke the one-tap suite, because every made-up job there is at one company. The list of matches now says which companies are waiting, and the suite checks it.
- **No automated application is confirmed as received.** No real form was opened or sent for this release.

## 0.6.71 · January 1, 2027 UTC

785/785 Node tests, type check, build and all 42 browser suites passed.

- With a made-up service, **Stop everything** refused new applications and approvals, gave the extension no job and started no browser. A stop while a form was being filled prevented Submit. Waiting work continued after it was turned on again.
- Document checks on 20 public postings are in [the build plan](docs/build-plan.md). No form was opened or sent.

## 0.6.70 · January 1, 2027 UTC

783/783 Node tests, type check, build and all 42 browser suites passed.

- An independent tester used the public site on a desktop browser, without the extension or owner sign-in. New tests cover the defects they reported and that are changed here.
- On six saved public QA postings and one real resume, kept outside the repository, Honest and Aggressive were identical before. They now differ on five. On the sixth, the resume has nothing more to add.
- The tester reports one application sent by hand on a Lever form and confirmed by the employer page. This is their report, not our check. **No automated application is confirmed as received.**

## 0.6.69 · January 1, 2027 UTC

772/772 Node tests, type check, build and all 42 browser suites passed.

- From the real toolbar popup on a made-up form, the extension chose Canada, Ontario and one Toronto from lists. It left a missing option, a personal question, an answered list and a button that could send the form alone. Reading the form opened nothing.
- Outside the repository, the same code ran on list components from react-select, MUI, Headless UI, Downshift and Radix, eight in all. It chose the right option in all eight and chose nothing when the saved value was missing. The lists closed afterwards.
- Lists on real Workday, BambooHR, SmartRecruiters and iCIMS forms are still not checked. **No real application is confirmed as received.**

## 0.6.68 · January 1, 2027 UTC

771/771 Node tests, type check, build and all 42 browser suites passed.

- From the real toolbar popup on a made-up copy of the site, **Copy my profile** listed the details first and saved them only after **Save in extension**. A private work permit note and a gender answer were not copied.
- A made-up form then took the address, ON as the province, the postal code, a saved answer and the copied resume. After **I submitted it**, the same job showed a warning when opened again.
- The built website opened that application as a Tracker draft. Nothing was saved until **Save application**. Four malformed reports and a repeat were refused.
- On one public Workable form, the reading and filling code filled eight fields with made-up values, including address, province and postal code. Outgoing form requests were blocked and nothing was submitted. This used the page code directly, not the popup.
- Workday, BambooHR, SmartRecruiters and iCIMS forms are still not checked on real pages. **No real application is confirmed as received.**

## 0.6.67 · January 1, 2027 UTC

768/768 Node tests, type check, build and all 42 browser suites passed.

- With synthetic jobs, each Auto-apply limit left out only a known mismatch. A lowest match started the job that fits, left out the one below it and did not start a job whose description could not be read. A company with a recent interview was skipped, and came back after 30 days. Turning Auto-apply off deleted the resume text, scores and check history.
- From the real toolbar popup, **Fill this form** filled four made-up layouts after the review: ordinary labels, named groups, web components and a same-site frame. It left work permit, legal name, consent, already filled and replaced fields alone, stopped at a password and at Workday's self-identification step, did not touch another site's frame and pressed no button.
- On one public Workable form and one public Jobvite form, the same reading and filling code recognised the fields and filled the name, email, phone and city with made-up values. Outgoing form requests were blocked and nothing was submitted. The Workable resume field was recognised but not filled. Jobvite's resume opens from a button and stays with the applicant. This used the page code directly, not the toolbar popup. It found two faults, now fixed: a resume field named “Resume Choose file” was missed, and a citizenship question could have taken a saved answer.
- SmartRecruiters answered the automated browser with a refusal, and iCIMS could not be reached. **Workday, BambooHR, SmartRecruiters and iCIMS forms are not checked on real pages.**
- With a made-up mailbox, a receipt updated the only uncertain application at its company and nothing where two were uncertain. A code's digits never left the mailbox.
- Contacts came only from sentences addressed to applicants. Accommodation, fraud, privacy and agency addresses were left out.
- This has not run on a live employer's form. **No real application is confirmed as received.**

## 0.6.66 · January 1, 2027 UTC

758/758 Node tests, type check, build and all 41 browser suites passed.

- With synthetic jobs, Auto-apply filled the matching forms and submitted none. The owner approved one, which was then submitted once. Turning Auto-apply off deleted the other form and its files. A change of settings kept waiting forms and answers.
- The website's default was **Ask me first**. **Submit without asking** had to be chosen and then behaved as before.
- The alert script showed its one fixed sentence in Chromium. Signature, allowed push hosts, a push address that is gone, a failing push service and disconnecting a device were checked with made-up addresses. **No alert was sent through a real push service or to a real phone.**
- In the first full run, `connected` and `partner-export` failed because their lists of allowed site files did not include the new web app manifest and icon. Both lists now name those two files, and both suites passed when run again.
- The first GitHub run failed in `alerts-smoke`, because Playwright's small headless browser always denies notifications. The suite now uses full Chromium, as the extension suites do. The website did not change.
- This has not run on a live employer's form. **No real application is confirmed as received.**

## 0.6.65 · January 1, 2027 UTC

752/752 Node tests, type check, build and all 40 browser suites passed.

- A synthetic Ashby form asked two questions after the website was closed. A second tab with no copy of the files answered them, showed the completed form and submitted once after approval. The files were then deleted.
- Another device, a script click, a second answer, a missing, repeated or extra answer, and an answer after 24 hours were all refused. Waiting 24 hours deleted the files and answers.
- The test first showed that a script click on the button could send answers. The button now checks for a real tap.
- A remembered answer appeared in the list and could be removed. Reuse on a later form was checked only through the request the site builds.
- This has not run on a live employer's form. **No real application is confirmed as received.**

## 0.6.64 · January 1, 2027 UTC

750/750 Node tests, type check, build and all 40 browser suites passed.

- Synthetic Greenhouse and Ashby forms revealed three questions one after another. Each missing answer came back to the applicant, and the answered form was submitted once. A form that never stops adding questions goes to the applicant. A synthetic Lever form on the laptop did the same with one revealed question.
- The completed form waited with no browser open and the website closed. It was approved on a phone-sized screen and submitted once. A script click, another device, an old approval, a second approval and a form that filled in differently all submitted nothing. Cancelling, or waiting 24 hours, deleted the files and answers.
- This has not run on a live employer's form. Each approval fills the form twice, so it uses about twice the browser time.
- **No real application is confirmed as received.**

## 0.6.63 · January 1, 2027 UTC

748/748 Node tests, type check, build and all 40 browser suites passed.

- The questions on 72 public Greenhouse and Ashby forms, one per employer, were read once with synthetic details. Nothing was typed, uploaded or sent. The same saved fields were then decided by the old and new versions. Required questions left for the applicant went from 318 to 280. Each new answer was read by hand and matched its approved fact. One existing answer was unchanged and only moved in the list.
- Most forms still ask something. 4 of the 72 needed nothing more in both versions.
- **No real application is confirmed as received.**

## 0.6.62 · January 1, 2027 UTC

747/747 Node tests, type check, build and all 40 browser suites passed.

- One job from each of 130 employers that show Greenhouse openings on their own site was looked up by its Greenhouse address. 129 led to that employer's own site and had a Greenhouse form. The last one sent every address back to its general page.
- 32 of the new jobs, including all 12 testing roles, were opened as public forms with synthetic details held on the test machine. All 32 were open and could be read. Nothing was typed, uploaded or sent.
- The collector ran once against the real daily file. Canada has 3,388 jobs, 990 of them on Greenhouse or Ashby, and 173 testing roles. The worldwide list stays at its size limit, so 196 of the oldest listings outside Canada were left out.
- Duplicate protection was checked on this machine with a private application list. It recognized jobs already applied to under another spelling of the company name.
- **No real application is confirmed as received.**

## 0.6.61 · January 1, 2027 UTC

747/747 Node tests, type check, build and all 40 browser suites passed.

- Before keeping older testing roles, 98 Greenhouse and Ashby postings dated 30 to 180 days back were looked up on the employers' public boards. 94 were still open, including 36 of 38 testing roles.
- The collector ran once against the real daily file. Joined with the other published listings, Canada went from 2,014 to 3,297 jobs and testing roles from 98 to 161. The worldwide list reached its size limit, so 105 of the oldest listings outside Canada were left out.
- The Canada search file grew to 3.9 MB, about 510 KB compressed. On a phone-sized screen with a slowed processor the Canada page opened and a search for QA returned 157 results, against 94 on the live site.
- **No real application is confirmed as received.**

## 0.6.60 · January 1, 2027 UTC

747/747 Node tests, type check, build and all 40 browser suites passed.

- The reader was run on 1,792 public Greenhouse and Ashby postings in Canada. 16 named the person the role reports to and 226 stated only a title. The distinct results were read by hand and no wrong person or title was seen. The other postings say nothing usable, and the window says so.
- Three live testing job postings at one employer were read again through the same code and returned the person each one names.
- No message was sent and no profile site was opened. **No real application is confirmed as received.**

## 0.6.59 · December 31, 2026 UTC

744/744 Node tests, type check, build and all 40 browser suites passed.

- The reminders were read against 50 distinct questions collected from public testing job forms, using a resume held on the test machine. 20 questions showed something from the resume or named a missing skill. 13 of those offered a draft. The other 30 were left blank, including every question about work permission, pay, consent and motivation.
- The follow-up suite first failed because the new line is also a disclosure element. It passed after its selector was narrowed. The follow-up and One-tap suites ran again after a final spacing change.
- **No real application is confirmed as received.**

## 0.6.58 · December 31, 2026 UTC

741/741 Node tests, type check, build and all 40 browser suites passed.

- The form reader was run against 25 public Greenhouse and Ashby testing jobs in Canada with synthetic details held on the test machine. Nothing was typed, uploaded or sent. Every form was read.
- Required questions left for the applicant across those forms fell from 89 to 72. One question was filled because the test details also included the optional data consent.
- This check covers reading only. **No real application is confirmed as received.**

## 0.6.57 · December 31, 2026 UTC

740/740 Node tests, type check, build and all 40 browser suites passed.

- At phone width, from a local copy with the live job list and simulated pairing, the followed companies had 6 testing jobs ready. The new list offered 6 more companies. Adding all of them brought the total to 12. No sideways scrolling was found.
- Submit was not pressed. **No real application is confirmed as received.** Auto-apply was not turned on.

## 0.6.56 · December 31, 2026 UTC

739/739 Node tests, type check, build and all 40 browser suites passed.

- The owner's steps were walked through at phone width from a local copy with the live job list: setup, importing an application list, both job lists and the review sheet. Submit was not pressed. No sideways scrolling was found on the Apply pages.
- In that walk one opening appeared twice in Jobs. It appears once after the change, and the employer's other openings are still listed.
- The owner sign-in suite first failed because it did not open the new closed line. It passed after the test was updated. GitHub sign-in was tested with a simulated identity only. The live Deploy Hook is still not configured. **No real application is confirmed as received.**

## 0.6.55 · December 31, 2026 UTC

738/738 Node tests, type check, build and all 40 browser suites passed.

- The steps after an emailed code or a CAPTCHA were checked at phone width with synthetic data. The prepared files download, and the page has no field for the code.
- The Worker schedule was tested with a synthetic build address. It starts nothing for a recent list, a missing secret or any other address. **No real Deploy Hook has been called yet.** The owner has to add it first.
- One real Greenhouse application was tried with the owner's permission from a local copy of 0.6.54. The reviewed resume attached, all answers were filled and Submit was pressed once. The employer then asked for an emailed code, so the run stopped. **No real application is confirmed as received.**

## 0.6.54 · December 31, 2026 UTC

737/737 Node tests, type check, build and all 40 browser suites passed.

- The Apply flow ran on this build and service code, on a local machine, with one real public Greenhouse posting and Submit switched off. The reviewed resume attached, the owner's answers were entered in the app and the form reached the ready state. Before this release the same run stopped at the attachment.
- The synthetic Greenhouse form now replaces its upload box with the file name, as the real one does. The released 0.6.53 code fails on it.
- Removing an attached file before Submit still stops the run.
- No application was sent. **No real application is confirmed as received.**

## 0.6.53 · December 31, 2026 UTC

737/737 Node tests, type check, build, static release audit and all 40 browser suites passed.

- The confirmation page of 60 public Greenhouse postings, one per employer, was opened read-only. The old receipt check recognised 32 and the new one 57. Two never say that an application was received and one has no confirmation message. All three stay unverified.
- Ashby's public page code was read for its success panel. No real Ashby receipt has been seen.
- 20 real public forms, 12 Greenhouse and 8 Ashby, were opened without entering anything. Each has one Submit button that the pre-submit check accepts.
- Failure wording, a hidden message, a message about another job and an already-applied message still give "unverified" in the synthetic tests.
- No application was sent in this release. **No real application is confirmed as received.**

## 0.6.52 · December 31, 2026 UTC

736/736 Node tests, type check, build, static release audit and all 40 browser suites passed.

- The Apply flow ran on a local copy of this build and service, with one real Ashby posting and the owner's permission. The resume uploaded, all required fields were correct and Submit was pressed once. The employer's image CAPTCHA appeared, so the run stopped. **No real application is confirmed as received.**
- Three public Ashby forms were checked. All place the Submit button beside the field panel. The corrected fixture fails on the old code and passes on the new code.
- A real Greenhouse form was read with Submit off. It paused at a required data consent, as designed.
- The deployed private service was not used. It accepts only the owner's paired device.

## 0.6.51 · December 31, 2026 UTC

736/736 Node tests, type check, build, static release audit and all 40 browser suites passed.

- The Apply flow ran on this build against two real public postings with Submit switched off. One Ashby description loaded and was used for the draft. No application was sent.
- The dry run stopped before the Ashby upload because a cover letter was included and that form has no field for one. A real submission is still unverified.
- The direct employer suite timed out once while many suites shared the machine. It passed on a rerun without changes.
- Chromium only.

## 0.6.50 · December 31, 2026 UTC

735/735 Node tests, type check, build, static release audit and all 40 browser suites passed.

- The collector ran once against the real open list and a copy of the live feed. It made 63 requests in 17 seconds. Canada went from 275 to 1,549 openings on a copy taken before the 0.6.49 jobs were added.
- 48 of 48 sampled Greenhouse, Ashby and Lever links were open. Two Workday links and one SmartRecruiters link were read and were open.
- The new list was opened on desktop and phone sizes. No page was wider than the screen.
- Chromium only. No application was opened or sent in these tests.

## 0.6.49 · December 31, 2026 UTC

728/728 Node tests, type check, build, static release audit and all 40 browser suites passed.

- The collector ran once against the real Himalayas API and a copy of the live feed. It made 38 requests in 98 seconds. Canada went from 275 to 715 openings, and from 61 to 296 with a listed salary. Other sources were kept from the copy.
- The new list was opened on desktop and phone sizes and searched for three job titles. No page was wider than the screen.
- Chromium only. No application was opened or sent.

## 0.6.48 · December 31, 2026 UTC

725/725 Node tests, type check, build, static release audit and all 40 browser suites passed on the redesign.

- Two earlier runs each had one failure. `round-five` found a chosen role name cut short on phones, and `workspace` found the home page 4px too wide after a window resize. Both were fixed and all 40 suites passed on the final run.
- Text contrast and page width were measured on 13 pages in light and dark between 320px and 1360px. No text was below 4.5:1, or 3:1 for large text. Text over artwork is not measured by this check.
- `support-smoke` now checks that the home page motion finishes, never widens the page and stays off with reduced motion.
- Chromium only. No application was opened or sent.

## 0.6.47 · December 31, 2026 UTC

725/725 Node tests, type check, build, static release audit and all 40 browser suites passed. Form coverage was measured on 89 public question lists with placeholder answers. Twelve live forms were opened and read with every request except page loads blocked. Nothing was filled in or sent.

## 0.6.46 · December 31, 2026 UTC

721/721 Node tests, type check, build, static release audit and all 40 browser suites passed. The 26 suggested employers were read once from their public job boards with the site's own reader. Each had open Canadian jobs on a supported form. No application was opened or sent.

## 0.6.45 · December 31, 2026 UTC

Synthetic data only. 720/720 Node tests, type check, build and static release audit passed. All 40 browser suites passed. `laptop` and `paired` failed once while sharing port 4173 with other suites and passed alone. New checks cover the Gmail script against a synthetic mailbox, its narrow key, reply wording, follow-up searches, message limits and the Tracker save. The script has not run in a real Google account. The hosted check for `1522908` passed, which confirms the owner sign-in test fix.

## 0.6.44 · Local synthetic checks, December 31, 2026 UTC

Separate container and worktree, restored from the 0.6.43 bundle at `a1cd386` after matching its checksums and full commit. Node 24.24.0, existing locked dependencies, synthetic data only. No push, deployment, credentials, real applications or mail.

| Check | Result |
| --- | --- |
| 0.6.43 as received | 710/710 Node tests, type check and build passed. All 39 browser suites passed. Two needed the right setup. `laptop` had met another suite on port 4173 and passed alone. `owner-login` needs an owner build and passed with one. |
| Settings regression | The new test in `scripts/auto-apply-cloud.test.mjs` failed on the 0.6.43 worker and passed after the fix. It checks that a settings save releases waiting jobs, removes old details and submits each job once with the new details. |
| Final Node, type check and build | 713/713. Zero failures, cancellations or skips. Type check, extension checksum and asset budgets passed. |
| Final browser suites | 39/39, including both groups that could not start Chromium for the 0.6.41 handoff. `one-tap` now checks the wording for a stopped job. |
| Browser isolation | Chromium with the shared flags could not resolve Greenhouse, Ashby or the production site. Before the change, `cloud-form` and `autopilot` tried to connect to real Greenhouse, Ashby, hCaptcha and Workday hosts. A sandbox proxy refused them. |
| Static release audit | Passed with zero public employers and Outlook off. Artifact `c87f30556855d9c481ea76cb93e09ef5ce800be9f46d700df904e1525a3df281`. |

**Hosted CI finding.** The check on release commit `5e6b71f` failed in the newly added `owner-login` suite. It skipped the extension and paired suites that follow. Its fixture answered the sign-in callback with a redirect whose target the test could not intercept. Full Chromium hid this by reloading its error page. The headless shell used on GitHub does not. The old test failed locally on that shell and the corrected one passed. All 29 suites that launch it then passed on the shell. The remaining ten passed on full Chromium. No website or service code changed.

These are fixtures. Hosted CI after this correction, live owner access, employer acceptance and Microsoft consent remain unverified.

## 0.6.43 · Local synthetic checks, December 31, 2026 UTC

Isolated worktree at `c58a4db2be6afc4e2b6a1af6fce178cf7e9f822c`, Node 24.22.3 and existing dependencies. No dependency install or feed refresh. Builds consumed the existing static snapshot. Application, owner and mailbox inputs were synthetic. No real credentials, grants, applications or mail.

| Check | Result |
| --- | --- |
| Baseline and final `npm test` | 687/687 before, 710/710 after. Zero failures, cancellations and skips. |
| Focused Node reruns | Lever intake, store and single delivery 53/53. Outlook, Inbox and folder 59/59. Private queue and cloud 46/46. These overlap the 710 tests. |
| Type and package | `npm run typecheck` passed. `npm run build` passed for both loopback and offline production-mode settings including ZIP checksum and asset budgets. Used `WORKERS_CI=1 WORKERS_CI_BRANCH=careerkit/migration` for local origin selection only. |
| Static release check | `node scripts/per-job-readiness.mjs --release --json` found 347 files, zero published or matching employers, zero active website grants and Outlook off. Recheck with `--expect-sha256` matched artifact `1408167265da2f4b7b34ccf8e44bb8ec7bc2a61057e63d6da36e6b05c56cef6d`. |
| Chromium · partner-export | 17 single-application cases in a fixture build, plus website form and extension export/import. A changed processor yielded two GETs, zero upload POSTs, zero file scans and zero dispatches. The Lever cases use a real local SQLite ledger with stubbed provider and policies. Wrong, lost and later recovered receipts test the Tracker boundary. |
| Chromium · mail-provider, inbox, inbox-folder, tracker | Stubbed popup, identity and message endpoints. A second import with fresh consent kept one linked item and left Tracker unchanged. Covered cancellation, 401/403/429 handling, local imports, manual links, backup, deletion, private data checks and handoff states. The last three scripts use local loopback fixtures. |
| Chromium · owner-documents, cloud-form, dispatch | Mock portal forms, challenge stops and operator-controlled ZIP fixtures only. Pause and restart behavior of the Worker was tested separately with an in-memory service in Node. |
| Chromium · `npm run test:simulation` | File-only demo `32c88311bf6e0ab1a934ef4cc2c566bb1f7169eb98d583e8939a1469f2d7c765` passed review, virtual time, caps, missing answers, mock receipt recovery, no resend, pause, automatic simulation consent and reset. Checked widths 320, 390, 768, 1280 and 1366 in dark and light layouts. No non-file request or storage write observed. |

**Repeat-run finding.** After one passing run, another partner test passed all 17 single-application cases but saw a disabled export button immediately after reapproval. The test had no synchronization with the preview handoff. It now waits for preview focus and the included email, explicitly checks that inclusion and editing each reset consent, and observes enabled state with a five-second bound. No product gate changed. The final complete script and three extra isolated approval probes passed. The exact cause of the intermittent observation was not independently established.

These nine targeted Chromium scripts do not cover all workflows, browsers or devices. Hosted CI, provider acceptance, independent authorization, live transport, Microsoft consent, real mailbox behavior and automated delivery remain unverified. The manual and unverified paths remain necessary. See the [pilot gates](PILOT_CHECKLIST.md).

## 0.6.42 · Local synthetic checks, December 30, 2026

A detached full checkout at `04d7392` used Node 24.22.3 and installed project dependencies. No feed refresh, employer contact, mailbox account, production access, permission grant or deployment. The static build used the existing release snapshot. All application scenarios used fixtures.

| Check | Result |
| --- | --- |
| Baseline and final `npm test` | 662/662 before. 687/687 after. Zero failures, cancellations and skips. The final total includes 17 simulation tests. |
| TypeScript and builds | `npm run typecheck` passed. Local and production-mode `npm run build` passed with ZIP and budget checks. The latter used WORKERS_CI=1 and WORKERS_CI_BRANCH=careerkit/migration for local origin selection only. No hosted build command ran. |
| Static verification | `node scripts/per-job-readiness.mjs --release --json` checked 347 files. Rechecking the digest with `--expect-sha256` matched. No active public delivery grants, employers or Outlook. SHA-256 `eda98c53be4cd9e83a48fea47c4d2bf7e56beaa335198caee55e70168562ca97`. |
| Simulation | `npm run test:simulation` passed in Chromium. Run only by explicit actions. Two QA attempts, one lookup and two mock receipts. An unmatched result stayed unverified. Five attempts, three receipts, one unknown, one rejection and two lookups at the cap. Subsequent slot approval after midnight succeeded. Two automatic development mocks stayed at two on rerun. |
| Isolation | HTML SHA-256 `2187a0fa6ecad3a75c9e45d509e3bbc2140d9e355caad4d161a510d3a4cee4a0`. The practice UI stayed inactive outside file mode. No non-file request, popup, external link or Web Storage write observed. Checked for horizontal overflow at 320, 390, 768, 1280 and 1366 CSS pixels, light and dark layouts. |
| Delivery and owner regressions | `dispatch`, `partner-export`, `owner-documents`, `cloud-form` passed. Partner workflow covered 16 single-application scenarios including lost response, wrong receipt, blocked storage, concurrent records and recovery. Synthetic forms, in-memory service and temporary fixture overrides only. |
| Mail and existing website | `mail-provider`, `inbox-folder`, `inbox`, `review`, `tracker`, `autopilot`, `reset` passed. Intercepted Microsoft endpoints, selected synthetic MIME, delayed read and 401/403/429 stops, loopback pages and controlled files. Queue prepares drafts. |
| Limits | Twelve targeted Chromium scripts including the practice runner. No exhaustive browser matrix, real device, hosted CI, sandbox tenant, provider receipt or Microsoft authorization. The existing release remains unchanged. |

The named browser scripts above run as `node scripts/<name>-smoke.mjs`. The original saved-search selector failed in Chromium. Giving select controls explicit names fixed the issue. A legacy local port filter was unavailable on this kernel. The loopback cases ran under the project Chromium wrapper with external DNS disabled and Playwright request guards. Provider fixtures and the file rehearsal ran under the existing IP-blocking harness.

## 0.6.41 · Release checks, December 30, 2026

The isolated release worktree includes the production refresh marker from `4587355`, the Inbox HTTP repair and the fixes below. The initial run exposed an external draft regression. The rebuilt round-three, direct-employer and owner Apply tests passed. Each of the 25 website scripts has a passing result across that run and the targeted reruns. The separate simulated owner sign-in test also passed.

After the draft repair, TypeScript and all 662 Node tests passed without skips. The production-mode build with the checked-in feed passed the extension and size checks. Two offline release audits matched all 347 files with digest `c5b04e7b4b448805798d7648fcf7ed2448d35b955ab901f7532c20f16ab503b8`. It had zero enabled public destinations, zero website grants and Outlook disabled. The build skipped online feed restoration. A hosted build may have different feed contents and ZIP timestamps. These local checks establish no provider authorization or live delivery.

### Earlier local checks on 0.6.41

Synthetic fixtures and static files only. IP sockets were blocked for the test processes. No live provider, mailbox, application, OAuth grant or deployment was used.

| Check | Evidence | Result |
| --- | --- | --- |
| DEV41 | TypeScript no-emit and `node --test --test-isolation=none scripts/*.test.mjs` on Node 24.22.3. 662 passed, zero failed, skipped or cancelled. | Pass |
| HOST41 | Before the fix, revoking permission while reading the synthetic request returned 200. General and receipt-specific revocations during body processing or ledger lookup now return 403 without a reference. Authorized reads during a pause still succeed. 29 adapter and store tests are included in DEV41. | Pass |
| REC41 | Separate in-memory Node test of the applicant module with synthetic storage, locks, job and stub fetch. Zero preapproval attempts, one lost mock POST and three checks. A mismatched attempt failed. A valid receipt with storage full returned its reference and left the reservation unchanged. A duplicate was denied. The final check saved Applied and cleared the proof. | Pass |
| MAIL41 | The unit test covers absent, conflicting and invalid settings. An additional in-memory Vite build excluded a simulated Vite-only marker from the page and worker. No callback or provider was enabled. | Pass |
| BUILD41 | Static build, extension checksum and budget checks passed with the existing large-chunk warning. A repeat offline audit matched the 347-file build digest `116fdaa3404dbfafea26d378d7ad2a36747468c6397c55a5f32d53620076aae7`. Zero matching employers or web grants, Outlook off. The release-only check rejected loopback pairing as required. | Pass |
| GUI41 | The initial Chromium launch failed at Crashpad. A subsequent isolated run on the unchanged handoff used the existing local Chromium and blocked IP sockets. All 16 single-delivery scenarios, the form-only fallback, paired ZIP receipt import and Outlook fixture completed. | Pass with mocks |

### Local follow-up after the 0.6.41 handoff

The lightweight [handoff tag](https://github.com/madhukambampati/job-agent/tree/handoff/claude-v0.6.41-2c71bcd) points to `2c71bcd`. The changes below are outside that tag. [GitHub Actions](https://github.com/madhukambampati/job-agent/actions/runs/52851858756) passed type checks, 662 Node tests, build and five website scripts, then failed in `inbox-folder-smoke.mjs` at navigation with `ERR_NAME_NOT_RESOLVED`. The test denied DNS for every host but forwarded the local page to a loopback server. Extension and paired steps were skipped. The release commit needs its own hosted result.

| Local check | Observed result |
| --- | --- |
| Final local checks | TypeScript and 662 Node tests passed with zero failures or skips. The isolated build used one synthetic listing. Extension and asset checks passed with the existing large-chunk warning. Repeat offline audit of 116 files matched `ce4acdb9dd189c27fad447801e6ee8b1c10e00ee1524c03113701eba475c2fe2`. Zero enabled employer destinations or web grants, Outlook disabled. All 47 unpacked ZIP entries matched the pre-existing local build. |
| Inbox folder | The repaired test allows only the loopback preview and approved static GETs. It requires the exact Tracker URL, HTTP 200 without a redirect, the build CSP and no-store. Negative controls failed as expected for a missing route and a missing CSP header. Read-only picker, reviewed import, duplicates, mobile, file fallback, links and unchanged Tracker passed. |
| Outlook | Simulated denial ended before code exchange. After a valid first message, a second body returning 401, 403 or 429 caused no partial preview, save, automatic retry or Tracker change. The address and consent cleared. Successful reviewed import linked the selected job. |
| Employer | Compared uploaded resume bytes with the provider stub. Revocation at receipt release returned 403 without disclosing the reference. The unverified attempt survived until an authorized lookup. No second dispatch. A linked message alone did not verify submission. |
| Browser coverage | Repeated all 16 single-delivery scenarios, website-only fallback and approved extension import. The nine controlled Greenhouse/Ashby form cases and six owner document cases passed. Identity, forms, transport and responses were synthetic. No employer account or hosted browser service was used. |
| Packaged sender | Confirmed the unmodified ZIP has no enabled recipients. A temporary fixture copy passed consent, both attachments, receipt binding, verification, restart, duplicate prevention, pause, stop and cross-tab erase. The full hosted suite was not rerun. |
| Tracker | Reproduced zero-width job and status cells at 320 and 390 pixels after receipt recovery hit the simulated storage quota. Moving recovery controls below the details restored widths of 248 and 318 pixels. Also checked 768 and 1280. No change to application eligibility or retry behavior. |
| External draft | The full browser run timed out when reopening a saved external draft. Restored document preparation for an unsent board draft. On the rebuilt site, the same draft reopened without a duplicate Tracker row. After a simulated unverified attempt the primary action area offered only a history link. |
| Owner entry | Chromium initially stopped at Crashpad before page load. Retried with local browser IPC and IP sockets blocked. The optional owner build rejected the wrong identity and forged return and handled expiry, rate and capacity limits. A synthetic Greenhouse receipt reached Tracker. |
| Scheduled feed | A missing, repeated, future, exactly hour-old or expired marker caused zero source calls. A request just inside the hour and newer than the snapshot reached the stub sources. Simulated failures preserved the snapshot. |

The branch comparison at verification time showed 25 local commits and one remote-only commit after `e005bda`. Remote `4587355` updated only `feed-request.json` from 12:09:55.185 to 19:50:34.497 UTC on December 30, with zero failures in both. Both markers had aged out. The timestamp requests collection and does not confirm a refresh. Release merge `3ce5c80` preserved the production marker and failure count. Check the current remote again before pushing.

Run `node scripts/inbox-folder-smoke.mjs`, `node scripts/mail-provider-smoke.mjs` and `node scripts/partner-export-smoke.mjs` with the locked dependencies, built loopback ZIP and isolated Chromium. Real pilots require [separate approvals](PILOT_CHECKLIST.md).

## 0.6.40 · Local, December 30, 2026

All candidate records and messages were fictional. Employer, owner and Microsoft operations used controlled fixtures. No live deployment, account, authorization grant, mailbox read or actual delivery was tested.

| Check | Evidence | Result |
| --- | --- | --- |
| DEV40 | TypeScript no-emit and full Node suite. 660 passed, 0 failed, 0 skipped, 0 cancelled. | Pass |
| BUILD40 | Static build and MV3 integrity and budget checks. 347 files. Non-fatal large-chunk warning. | Pass |
| OPS40 | Repeated offline audit matched the expected digest. Zero grants and no Outlook configuration. The release-only check correctly refused a loopback extension. | Pass |
| HOST40 | Temporary SQLite databases and a stub Lever transport. Earlier ledger upgrades paused, cross-process stop and reopen, aged claims, long callbacks, rate limits, evidence retention and recovery. | Pass |
| APP40 | Browser suite included 16 individual outcomes through a dedicated test employer. Explicit approval, inline offline check then recovery, worker restart, wrong proof or receipt, missing receipt, login handoff and local draft, limits and concurrent changes. The complete pilot wrapper ran for Lever. Exactly one application POST in each loss case. | Pass |
| PROOF40 | The new regression initially accepted an extension result against an intake attempt. It now rejects that change. Aliased URLs, same-length edits to Tracker and changed prior stages still block duplicate requests. | Pass |
| MAIL40 | Stub Graph consent, identity mismatch, paging, substituted content, restricted body selection and cancellation. Local mail and folder import, links, deduplication and deletion. No Tracker mutation from a message. | Pass |
| QUEUE40 | Forced blocked worker in Chromium. One manifest read, specific local error, no additional handoff. Ordinary feed failure retries remain bounded. | Pass |
| UI40 | Independent Chromium contexts on 0.6.40 at 1280 and 390 px, plus 0.6.39 at 390 px. Canada QA preferences produced three reviews, zero mock sends before approval, recovery, unresolved attempt, three categorized sample messages, duplicate prevention and namespace-specific reset. | Pass |
| ISO40 | One clean browser reproduced three worker policy violations in 0.6.38. Resetting the 0.6.40 fixture preserved both earlier saved queues. Returning to 0.6.39 with saved Canada QA filters produced three drafts and no sends. Each walkthrough used only local GET requests. | Pass |

Targeted scripts run with local Chromium and isolated fixtures were `scripts/partner-export-smoke.mjs`, `scripts/mail-provider-smoke.mjs`, `scripts/autopilot-smoke.mjs`, `scripts/inbox-smoke.mjs`, `scripts/inbox-folder-smoke.mjs`, `scripts/tracker-smoke.mjs`, `scripts/reset-smoke.mjs`, `scripts/owner-documents-smoke.mjs`, `scripts/cloud-form-smoke.mjs`, `scripts/direct-smoke.mjs`, `scripts/dispatch-smoke.mjs`. This run covered targeted Chromium scenarios. Other browsers and hosted providers require separate validation.

The first preview harness called the old Inbox import signature. The corrected harness supplies only in-memory synthetic .eml files. A test during the fixture server restart was discarded and rerun. The versioned GUI uses a simulated employer contract. The separate pilot tests use the actual server code with stubbed provider responses. Neither establishes live compatibility.

- Static artifact digest `38a43e2d2ab1f53fbbef82c82bdefdf20388fd34e604c1228b5ab62c55fb24b8`
- Loopback extension digest `efeba152b1f353cfd5d1d26fc6d6dd3dd1cdb8be2f42268c1e80e3331295ae55`
- External gates remain [blocked](INTEGRATION_VALIDATION.md). No production delivery result is inferred.

## 0.6.39 · Local, December 30, 2026

All applicant data, messages, provider replies and employment scenarios were synthetic. Owner form tests used fixtures. The Outlook pop-up and provider were stubbed. Real owner authentication was not exercised. No real grant, mailbox, job application, message, paid service, public deployment, hosted monitoring or hosted CI run was used. The 0.6.38 interactive preview is a separate artifact with its own local and tab storage. It does not exercise the new build.

### Local build record

- Scope `offline-static-only`, 346 files. The second offline read matched the first artifact digest. Both verified zero enabled public employers, Outlook off and no policy failures. The stricter `--release` check deliberately refused this loopback-only extension. Rebuilds and public feed changes can alter the digest.
- Artifact SHA-256 `1ca6e000f4030bb49563aaa9d6cad3b3e1c6f3267b930d19d980c0575aab4443`
- Local extension ZIP SHA-256 `5101548da319d9bd864496872ca4546c391ba93bc160afe2d8028cf87b1f7ffe`

### Verification evidence

| ID | Procedure and observed result | Outcome |
| --- | --- | --- |
| DEV39 | Node 24.22.3. TypeScript passed. The full Node suite passed 642 tests with zero failed, skipped or cancelled, including all pilot and tab cleanup cases. | Pass |
| WEB39 | The website and MV3 extension built. ZIP integrity and asset budget passed. Vite reports a non-fatal large chunk warning. Local pairing remained loopback. | Pass |
| JOB39 | In Chromium, start with a synthetic profile and select one posting. The 15 single-job cases in `scripts/check-single-delivery.mjs` cover normal acceptance, approved Lever, ambiguous Lever, lost browser response, unsupported browser, wrong receipt, disconnection, login, changed requirements, reset, closure, throttling, denied Tracker storage, denied proof storage and competing record. Synthetic clicks could not submit. The successful review checked the exact file contents and minimum approved fields. Pre-send stops made no application POST. Manual downloads were checked on login. | Pass |
| LED39 | Same script with real temporary SQLite and mocked provider. After the mock receipt was committed, drop the client response, add a Tracker note, pause sends, reopen the database and reload the page. The first mismatched receipt left the row unchanged. A second lookup resolved the receipt, preserved the note and left the provider POST count at one. Ambiguous upstream success remained unverified after an Applied-like message. | Pass |
| HOST39 | Receipt proof binding, provider response provenance, rejected files, revocation, rate limits, client disconnect, candidate duplication, paused pilot, denied dispatch and read access were exercised with synthetic requests. The new pilot wrapper was tested separately from the browser fixture. SQLite checks cover concurrent access, persisted reservations, aggregate health, private storage, upgrade and stop controls. | Pass |
| HAND39 | `partner-export-smoke` also covered the separately authorized form handoff, file fallback, extension approval, mock receipt and Tracker import. `owner-documents-smoke` and `cloud-form-smoke` exercised paired document handling and mock Greenhouse and Ashby states including wrong receipt, CAPTCHA and ambiguous results. | Pass |
| PORTAL39 | `direct-smoke` verified mobile Pinpoint disclosure, an empty mock employer form, reviewed files and unverified status. It also covered other synthetic job links, lookalike rejection, filters, expiry and privacy. `dispatch-smoke` confirmed the local ZIP has no enabled employer. A controlled extension fixture checked authorization, fields, documents, receipt matching, verification, stop, pause, restart, duplicates and deletion. | Pass |
| MAIL39 | `mail-provider-smoke` covers popup, consent, account mismatch, selection, header paging, cancellation, worker-only MIME, saving reviewed text, linking and cross-tab clear. Unit checks cover failed or expired access, malformed content, provider errors and no automatic retry. | Pass |
| LOCAL39 | `inbox-folder-smoke`, `inbox-smoke`, `tracker-smoke` and `reset-smoke` covered folder rescan, local import, unsafe content, categorization, links, deduplication, storage, mobile, editing, export/restore, clearing four tabs, restoring the page and preserving unrelated data. | Pass |
| OPS39 | Local release tests exercised missing chunks, extension and policy drift, modified and restored synthetic artifacts, loopback rejection and absence of mailbox activation. No public operator endpoint was added. | Pass |
| LIVE39 | No written employer approval, sandbox tenant, host controls, independently observed provider application, tenant consent, mailbox, hosted CSP or rollback rehearsal. Continue with [the pilot checklist](INTEGRATION_VALIDATION.md) only after authorization. | Blocked |

Ten targeted Chromium scripts ran here, independent of the 642 Node tests. This was not a cross-browser or full hosted CI pass. The first Chromium launch could not use local IPC within the default sandbox. The mock provider tests passed under a process-level IP socket block. A separate Landlock wrapper for local HTTP tests was unavailable. Re-running with the existing local-only route guards, DNS restrictions and synthetic fixtures passed. No tests needed a production session.

### Interactive preview, earlier build

The isolated 0.6.38 preview passed three simulations at 390 and 1280 CSS pixels in fresh contexts. A lost response was resolved by one lookup, an unverified record stayed unverified, both receipts had matching IDs and all three jobs blocked duplicate sends. Three categorized messages were reviewed, linked and deduplicated. Reset preserved synthetic storage sentinels for the regular app and earlier demos. Browser request guards saw only local static GETs. The preview server refused non-read methods. A first test with three roles at the same company correctly reached the limit, so the third synthetic role was placed at a second fictional employer.

## 0.6.38 · Local, December 30, 2026

Node 24.22.3 and Chromium on Linux. No real account sign-in, mailbox, candidates, employer, production Worker or hosting run. All job and message interactions for this change used synthetic data and stubbed providers.

| Check | Procedure and observed result |
| --- | --- |
| BUILD-38 | Local type check, build, ZIP verification and budget checks passed. 346 site files, largest asset 1,271,915 bytes. Vite reported the existing chunk size advisory. |
| UNIT-38 | `npm test` passed 618 tests, zero failures, skips or cancellations. Includes authorized posting checks for both Lever regions, ledger restart, access denial, revocation, CORS, receipt behavior and mailbox permissions. |
| GATES-38 | `node scripts/per-job-readiness.mjs` found no current dedicated publication or web grants, no eligible employers and no configured Outlook callback and worker policy. Expected disabled result. |
| SEND-38 | `scripts/partner-export-smoke.mjs` passed ten single-job cases, the separate prefill-only path and the packaged extension confirmation import. Accepted, ambiguous, interrupted, wrong-attempt, unsupported-browser, login, changed-field and stale-profile conditions used intercepted traffic. Direct send hid the blocking Track button. Untrusted clicks did not trigger requests. |
| RECONCILE-38 | The stub accepted once and the employer committed the ID. Dropped the browser response, reopened the SQLite file, reloaded Tracker and checked the receipt. A wrong attempt stayed unverified. A second explicit read of the correct reference updated the original row with one provider send total. The no-receipt case stayed unverified after a message was linked. |
| OWNER-38 | Private owner document and cloud form smoke tests passed. Simulated Greenhouse and Ashby forms checked text and DOCX uploads, a missing field, changed form, late challenge, code, CAPTCHA and wrong or ambiguous receipts. Owner access and live browser service were not used. |
| MAIL-38 | Chromium provider test with intercepted sign-in and Graph. Wrong account blocked listing, cancelling after headers fetched no bodies, one selected interview message retrieved, linked and saved. No mailbox sends or status changes. Local Inbox, folder and Tracker regression scripts passed, including mobile controls, import/export, duplicates and privacy. |

An early parallel build replaced the extension ZIP during the partner test. The suite now captures the built ZIP before starting browser cases. A clean rerun passed. All seven targeted Chromium scripts passed. Wider cross-browser and hosted CI validation remain outstanding. The release remains blocked on [external validation](INTEGRATION_VALIDATION.md).

## 0.6.37 · Local only, December 30, 2026

Production was not exercised. Applicant profiles, job data used in the application flows, browser sessions, sign-in responses, provider requests and messages were synthetic. Microsoft, GitHub sign-in and employer transports were intercepted. No employer verified an actual candidate application.

### Reproduction and evidence

| Check | Exercise | Observed locally |
| --- | --- | --- |
| CI-37 | Inspect the [failed job](https://github.com/madhukambampati/job-agent/actions/runs/52820701260/job/163505417744) and run `scripts/round-three-smoke.mjs` | The obsolete draft locator stalled after a copy change. The existing fix in `f64b796` checks the current draft-only message and unsent state. Passed locally. GitHub has no run for these local changes. |
| QA-37 | `npm run typecheck`, `npm test` and focused receipt and mail tests | TypeScript passed. All 600 tests passed. The focused rerun of 40 tests includes the last restored placeholder receipt assertion. Counts overlap. |
| JOB-37 | `scripts/one-tap-smoke.mjs` with a local Worker, temporary storage and controlled forms | Review, untrusted click rejection, cancellation, original file, tailored DOCX pair, missing answer, changed profile protection, identical resumed bytes and Greenhouse and Ashby receipt evidence in Tracker. No live browser service. |
| AUTH-37 | Build with the owner option on, a reserved site origin and a synthetic public client ID. Run `scripts/owner-login-smoke.mjs` with that build. | Wrong account, forged return, expiry, limits and unconfigured access rejected. Authorization alone sent nothing. The synthetic Greenhouse receipt appeared after approval. Callback and isolated mail worker policies generated successfully. |
| INTAKE-37 | `scripts/lever-intake.test.mjs` and `scripts/check-single-delivery.mjs` via the partner export suite | Reviewed DOCX, letter conversion, approved origin, posting, provider sandbox substitute, rate limit, duplicate and malformed inputs. Both Lever browser cases linked imported mail. A receipt ID was required for Applied. An ambiguous result stayed unverified even after a matching Applied email. |
| MAIL-37 | `scripts/inbox-folder-smoke.mjs`, `scripts/inbox-folder.test.mjs` | Folder and multiple-file selection, duplicate suppression, same-size replacements, explicit saves, editable links and categories, narrow layout, disconnect and no changes to Tracker. |
| GRAPH-37 | `scripts/mail-provider-smoke.mjs`, `scripts/mail-provider.test.mjs` | Simulated OAuth popup, wrong account stopped before reading messages, one read using the dedicated worker, MIME parsing, Interview suggestion, review and save, and View application. No mail token in browser storage. |

### Local regression coverage

Ran all 37 configured Chromium scripts individually on Linux with Node 24 and the local Chromium executable. The 25 website checks, seven unpacked extension checks and five packaged or paired checks all passed. The separate owner-enabled build and sign-in check bring the total to 38 different browser scripts. The earlier 40-test subset belongs to the same 600 unit tests. The final full unit run passed 600 with no skips. These are distinct from a hosted CI run.

- The portal fixture exercised 94 supported fields out of 94 and left all 30 manual fields untouched across six forms. It used synthetic receipts. The layout checks used controlled copies and did not submit. Verification covered sign-in, CAPTCHA, MFA, independent applications, cancellation and prevention of replay.
- The partner suite covered accepted, Lever approved, Lever ambiguous, wrong receipt, disconnected, login, changed requirements and profile reset. It also checked the independent prefill permission and ZIP handoff. The default ZIP refused employer dispatch without grants.
- Touch QA inspected 2,370 targets with zero reported size issues. This checks one accessibility property on Chromium. Physical devices, Safari and assistive technology remain unverified in this iteration.
- During development a file safety check also matched the DOCX theme's object defaults. Restricting that check to exact element names fixed valid templates. All six adapter tests then passed. A sandbox launch restriction and a later 200-second local harness limit interrupted separate partner test attempts. The complete rerun with a longer local allowance and blocked external traffic passed.
- The workflow YAML parsed and all referenced scripts were present. The browser install was not repeated here. A local browser was already available. The workflow keeps one runner and separates website, unpacked extension and paired checks.

### Build artifacts

The final local `npm run build` generated 346 static files. The largest asset is 1,271,915 bytes. Vite still warns about chunks over 500 kB. Extension integrity and the static asset budget passed. The default build has no Outlook redirect route, Microsoft network policy or active single-send grants. The optional build used a synthetic application ID, never a provisioned registration.

The per-job, folder, Round 3 and help page checks passed again after rebuilding. The final prompt copy change was followed by another type check, all 600 unit tests, a rebuild and a successful per-job repeat including the mobile questions, approved files and receipt dialog.

The local `dist/aspirantsforyou-extension.zip` manifest is 0.6.37. Its SHA-256 for this build is `1db00c20317f6a351d31e93b8f14b28ba81fcf6096fb5d9f2a855557ebe5d8cf`. Future ZIP timestamps may change the checksum.

### Open release gates

No public intake grant or Outlook client is enabled. The production owner identity flow, live Greenhouse and Ashby layouts, a real Lever account, an employer receipt, Microsoft consent and remote GitHub Actions are **unverified**. The controlled tests do not establish live delivery. Do not test by contacting employers. Use approved sandboxes.

## 0.6.36 · Local development, December 30, 2026

All applicant identities, documents, messages, owner interactions and employer responses used in these tests were synthetic. Browser fixtures intercepted the employer protocol. No live ATS, OAuth session, mailbox or Cloudflare Browser Run instance participated. For the partner, cloud form and owner documents simulations the process also denied internet sockets at OS level. The other local browser checks used loopback and disabled external DNS.

### Checks and outcomes

| Check | Action and evidence | Result |
| --- | --- | --- |
| WEB-01 | Open an approved synthetic listing from Jobs on a narrow viewport. Confirm both documents. Check the employer requirements, reuse a factual answer and supply missing notice. A script-generated click was ignored. A trusted click issued the second public GET and one multipart POST with only requested values plus two DOCX files. Unzipped both and checked their contents. | Pass. Tracker was unverified before the response, then Applied on a matching HTTP 201. The job card showed the test receipt and linked to Tracker. |
| WEB-02 | Substitute a different attempt in a successful response or disconnect after dispatch. Reopen the job list. | Pass. Both variants retained the pending attempt ID and unverified outcome. No second Apply or automatic retry. |
| WEB-03 | Return a login request, change the requirements to a declaration during final authorization, or clear the applicant's profile before the second check returns. | Pass. No document POST and no false Tracker outcome. |
| WEB-04 | Existing approved review form, controlled extension intake and ZIP fallback in the same partner suite. | Pass. The review form stopped at manual submission. The separate extension fixture used explicit permission and a controlled receipt. |
| INBOX-01 | Parse raw synthetic messages and MIME alternatives, evaluate all category labels, ignore attachments and avoid rendering active content. Use original email source, an .eml import, a message containing a remote image, application linking and a labeled application acknowledgment. | Pass. Save is explicit. No mail resource was fetched. No application changed status. The initial test used an ambiguous selector. The corrected category selector passed. |
| INBOX-02 | Exercise the mobile list, search, category counts, linked Tracker view, backup restore, malformed backup rejection, message deletion, global data export and clear. | Pass. Unread state, application links and removal matched stored data. |
| OWNER-01 | Run private form code against intercepted Greenhouse and Ashby layouts. Check reviewed document upload and text, missing fields, changed attachment, code challenge, foreign destination, stale panels, wrong requisition and contradictory evidence. | Pass. Six document scenarios plus nine form groups, including six ambiguous receipt examples. Generic Done, hidden text, mismatched IDs and negative responses gave no confirmation. |
| PORTALS-01 | Run the paired locally built ZIP on controlled Lever, Greenhouse and Ashby pages. Review draft details, factual answers and DOCX contents. Check simulated receipt transfer. | Pass. These are assisted flows. The applicant submits at the employer site. |
| REGRESSION-01 | Repeat the corrected draft-only assertion, document generation and Tracker checks in round-three-smoke. | Pass. The application remained a draft. |
| OWNER-02 | The local owner simulation runs the real Worker logic with in-memory storage, synthetic employers and a browser fixture. Confirmed the Greenhouse result in Tracker with timestamp. Tested Ashby questions, reviewed files, the duplicate guard, CSV exclusions and scheduled pause/resume in the isolated fake device. | Pass. No production setting was read or changed by this simulation. |
| MANUAL-01 | Open a mobile Pinpoint job, download reviewed DOCX, open a simulated blank form and save or report an uncertain outcome. Exercise portal filters, expired jobs, employer link validation and privacy. | Pass. No automatic confirmation or silent upload. |
| TRACKER-01 | Check list, board, calendar, mobile, duplicate checks, filters, export, restore, handoffs, local files and outcomes. | Pass. Privileged access was unnecessary for the local record and message tests. |
| MOBILE-01 | Review the final send action with a 390 × 850 Chromium viewport after completing the missing field. | Initially below the fold. Tightened spacing and kept the approval action visible. The updated check verified its on-screen position and no horizontal overflow. |

### Execution

- TypeScript passed. `npm test` passed 573 of 573, no skips. A pre-existing simulated scheduler returned only a success label. With the stricter Worker it correctly became unconfirmed. The positive mock now supplies evidence for its exact posting. Negative tests still reject missing and mismatched evidence.
- `npm run build` completed with Vite's large chunk warning. The repository's asset budget and local extension ZIP integrity checks passed. The local package targets a local preview. Use the production ZIP only with the production site. The final local manifest reads 0.6.36. CRC validation passed. The production-style local assets contain neither the test grant nor the synthetic employer origin, and ordinary website connections remain same-origin.
- Nine distinct Chromium scripts passed during this change. They were `partner-export` (including the six dedicated website scenarios), `inbox`, `tracker`, `cloud-form`, `owner-documents`, `one-tap`, `connected`, `direct` and `round-three`, each under `scripts/*-smoke.mjs`. The controlled per-job scenarios were repeated after adjusting the mobile layout. One repeat overlapped a build that replaced the ZIP while the browser was running. All six single-application scenarios passed before the legacy extension step stopped on a missing build file. Repeating the entire partner-export suite against the completed ZIP passed at 19:38:28 UTC. An exploratory command also tried a nonexistent round-four script. It is outside the defined suite and is excluded from the count.
- Scope was targeted regression, not a full repeat of every CI script. No live application, mailbox, employer account creation or browser sign-in was tested. WebKit, Firefox, real mobile devices and real employer receipts remain unverified. No production grant exists for the new public path. Consent, mailbox integration, employer authorization, billing and delivery rights cannot be inferred from local tests.

## 0.6.35 · Production verification, December 30, 2026

- Published to [the existing Worker](https://job-agent.madhukambampatiqat.workers.dev/) from [e005bda](https://github.com/madhukambampati/job-agent/commit/e005bda5bb0938a52c2fdba8969ec4a311cc322b) on `careerkit/migration`. The production branch was fetched and checked first. The local candidate `c45ddd7` had a separate unpublished planning document in its history. Replaying its 46-file change over production base `18c195a` kept that document private. Both patches had SHA-256 `a6b2df522a9a09c1d50dd904bec37925fd86ce0bb48657126c42fb2e525d9e3b`. Normal push, no force. Verified the remote tip.
- [Workers Builds · job-agent](https://dash.cloudflare.com/6cca833ba05f371cd0f62f9a04eb5b8c/workers/services/view/job-agent/production/builds/2c0ee5a4-b2f2-4978-a2c2-85941526580a) reported success at 19:13:48 UTC after starting at 19:11:57 UTC. During rollout the old ZIP and a Canada page still appeared on early reads. Subsequent uncached requests returned HTTP 200 for all nine targets. Home, Jobs, Canada Jobs, Apply, Profile, Tracker and Help referenced `index-CzK88HVa.js`. The remaining two targets were the extension ZIP and checksum. ZIP CRC and production origins passed. Seven changed extension files matched the release. Manifest version **0.6.35**. ZIP, checksum file, Apply and Help agreed on SHA-256 `6713635c407a38a8551882e4ef5108509c42fe0d5527765bae9f28ef055a3ede`.
- In two fresh Chromium sessions (390 and 1366 CSS pixels wide), the harness fulfilled browser requests with TLS-verified, read-only production GET responses including CSP. It blocked other origins, writes and service workers. Both Canada SDET searches yielded 45 results at check time. Jobs → Apply, Apply reload, Review queue off, One job, Tracker List/Board/Calendar, reload, Profile → Apply and a new Apply tab passed. Zero reported page errors and no cookies. These checks did not use the owner's browser, credentials or an employer application.
- [GitHub Actions run 52820701260](https://github.com/madhukambampati/job-agent/actions/runs/52820701260/job/163505417744) failed independently of Workers Builds. TypeScript, all 559 unit tests, build and the first ten browser scripts passed. The next script timed out looking for outdated draft wording at `scripts/round-three-smoke.mjs:187`. The page says “Draft only · Nothing sent.” The corrected exact assertion passed against the release build locally, including the separate check that no new page opened. The remote CI run remains failed. No further push was made.

## 0.6.35 · Pre-release per-job changes, December 30, 2026

### Read-only production trace · 0.6.34

A fresh 390px Chromium session loaded the public Jobs site with GET requests to the production origin only. The site referenced `/assets/index-B5rO5Zj5.js`. SDET in Canada exposed the following destinations. Outbound forms were not visited. No applicant information was entered. The blank Vena form was reported by the applicant. The review and outcome branches below were traced in the deployed code and exercised locally with intercepted employer pages.

| Observed listing | Live route | Why |
| --- | --- | --- |
| Vena Solutions, Senior Software Developer in Test (AI Products) | Review here, submit on Pinpoint. The outbound lifeatvena.com path ends in `4603e09b-0576-490c-8e46-0cc06913b44b/applications/new`. | `web/lib/employer-path.mjs` contains an individually verified 48-hour bookmark with no full description. It grants neither cross-origin form access nor submission rights. |
| Veeva, Associate Software Engineer in Test and Associate Quality Engineer | Manual on Lever. The job-specific destinations end in `/apply`. | `web/apply.tsx` in 0.6.34 initialized manual mode even with an extension present. A plain new tab receives no active-tab grant. |

`web/one-tap-button.tsx` and `web/lib/job-route.mjs` separate an eligible authenticated owner request from public preparation or a listing link. A direct form shortcut skips the review. The public employer registries in `extension/partners.mjs` and `web/lib/employer-forms.mjs` are empty. No public portal Submit click is enabled. Review queue prepares documents only. Owner cloud processing of eligible Greenhouse and Ashby jobs uses the private setup and independent server checks. Neither owner identity nor real delivery was exercised.

### Local verification

All employer forms, uploads, submission events, receipts, identity information and answers used for these tests were fixtures. No deployment or real application. Script names below map to `scripts/<name>-smoke.mjs`.

| ID | Action and expected behavior | Actual result and evidence |
| --- | --- | --- |
| 35-01 | Run the type check, Node tests, standard build, ZIP verification and static asset budget | Passed. 559/559 tests, no skips. 340 files. Local loopback extension SHA-256 `0adf3c9cc2facadfb529a3cb5e7ab049b8badbcfb6fa04151d0c72f10fbede3a`. |
| 35-02 | Choose a Lever or Greenhouse job in Jobs, or prepare Ashby from the queue. Read a single approved posting. Review and share selected documents and answers. | Passed in `connected` with the packaged extension. Each mock form stayed empty before approval. Name, email, one screening answer and two DOCX files were filled. Extracted document text matched the review. Work authorization remained blank. |
| 35-03 | Verify zero automatic submissions, then deliberately click the mock Submit button. Accept a matching result only after reviewing it. | Passed in `connected`. One mock submit per fixture. Lever returned to the same Apply sheet, Greenhouse exercised the cross-tab update, Ashby the separate Tracker path. There were no external requests. |
| 35-04 | Open a synthetic Pinpoint job at mobile width. Check copy and download controls, the blank form, then report uncertainty. | Passed in `direct`. The draft stayed local. Submission unverified had no receipt. Manual Lever, lookalike hosts, expiry, existing resume and saved jobs also passed. |
| 35-05 | Check selected fields and withheld declarations in intercepted forms, then test one-time facts, changed consent, tailoring, uploads and mismatched receipts. | Passed in `portal` and `applicant-extension`. Greenhouse 16/16, Lever 15/15 and Ashby 15/15 fixture fields. Five manual fields per portal remained untouched. Workday, SmartRecruiters and iCIMS controls ran only on reserved test origins. |
| 35-06 | Test a different tab, expired review, altered draft, stale timestamp, ambiguous records, repeated result and another job with the same title. | Passed in `bridge-return.test.mjs`, `apply-result.test.mjs` and `application-status.test.mjs`. A mismatched result could not update the reviewed record. |
| 35-07 | Retest private service with controlled forms, unavailable upload, missing answer, challenge and incorrect receipt. | Passed in `one-tap`, `owner-documents` (six cases) and `cloud-form` (eight cases). A missing or mismatched confirmation is insufficient. Authorization and actual delivery on live sites remain unverified. |
| 35-08 | Regress local storage, history, mobile list, calendar, backup, duplicate checks, browser pairing, workspace navigation, lookup and optional-module failures. | Passed in `tracker`, `paired`, `workspace`, `batch-lookup` and `autopilot-load`. |
| 35-09 | Test single-job answer scoping, revoking approval, mobile dark mode, PDF and DOCX, support pages and the privacy marker. | Passed in `watch`, `support` and `browser`. The manual self-report was distinguished from observed confirmation. |
| 35-10 | Substitute an explicitly approved fixture registry in an isolated build. Exercise the website-only form and the separate consented employer intake. | Passed in `partner-export` with IP sockets blocked. The website stopped on login. The separate intake used the test-only recipient and receipt. This test grants no live permission. |

**Run totals** · 559 passing unit tests and 16 distinct passing browser scripts across the local work. The rebuilt ZIP and website were exercised together again in `connected`. The local ZIP is bound to loopback and is unsuitable for the live domain.

A matching observation requires a specific form, a trusted submission and a new visible same-job receipt in that document. A redirect, custom control, challenge or unfamiliar markup may require manual verification. An applicant declaration is labeled separately. No real employer is certified by this report.

## 0.6.34 · Apply loading fix

December 30, 2026. The live baseline was 0.6.33 at `729a23f`. GitHub Actions and Workers Builds both completed successfully. Read-only production checks verified the five main pages, the release-specific application code, the signed-off extension version and its published SHA-256 checksum, and the first segment of the Canadian feed. No employer submission was attempted.

| ID | Setup and steps | Result |
| --- | --- | --- |
| 34-01 | Load the v0.6.33 public site in clean Chromium using TLS-verified GET requests. Search Canada for SDET, open Apply and reload. Repeat while dropping the optional queue script in this test browser only. | 45 results. The normal case succeeded. Dropping the queue module reproduced “Couldn’t open Apply” on both visits. No access to the embedded browser’s original failing request, so its exact cause remains unconfirmed. |
| 34-02 | Run `npm run typecheck`, `npm test`, `npm run build` and a separate Vite build using the production origin with the public owner sign-in flag on | Pass. 550 of 550 unit tests, both builds, ZIP verification and static budgets. The default entry increased from 184.11 to 189.28 kB compressed. |
| 34-03 | Use the local production-origin build with the public Canada feed and intercept optional module requests. Search SDET, visit Apply, reload, return from Profile and open Apply in a fresh tab. | Pass. 45 results, One job available in all four cases, only the main JS file requested by the Apply page. No private service requests. |
| 34-04 | In `scripts/autopilot-load-smoke.mjs`, block queue, editor and Help modules. Exercise both unavailable features and return to the form. Also test the existing slow and failed Autopilot route. | Pass after switching a textarea assertion to its accessible role and name. The first selector timed out when reading a filled textarea. Title, company and description all survived. No submissions or external requests. |
| 34-05 | Run the `support`, `profile`, `review` and `round-five` smoke scripts against fixtures | All four passed, including ZIP comparison, resume defaults, profile isolation, local backup, review approval, screening consent and rate-limit handling. |

Release follow-up · The 0.6.34 fix shipped at `18c195a`. The owner reported successful reload, navigation from Profile and Review queue access in the affected embedded browser during rollout.

## 0.6.33 · Per-job Apply, local candidate

December 30, 2026. All applicant details, employer pages, file contents, receipts and identity provider callbacks used in these checks were simulated. No live application, owner login, deployment or change to a scheduled run occurred. The table covers targeted browser workflows for this patch.

| ID | Setup and steps | Expected and observed | Evidence |
| --- | --- | --- | --- |
| 33-01 | Type check, run the Node suite and build both the default site and the optional owner sign-in UI | Pass. 550 tests passed, zero failed. The standard build verified the extension checksum and static asset budgets. | `npm run typecheck`, `npm test`, `npm run build`, separate Vite output with `VITE_OWNER_SIGN_IN=true` |
| 33-02 | Start on a direct job with a saved resume. Compare a title-only role, a description, contact consent, changes to documents, job expiry and progress in Tracker | Pass. Local drafts disclose the next step. No score for a title-only draft. Editing invalidates approval. The board destination stays distinct. | `direct-smoke`, `review-smoke`, `tailoring-modes.test`, `candidate-missing.test` in scripts |
| 33-03 | Enable the sign-in UI, open a synthetic Greenhouse listing as a visitor, choose Apply and resize the review | Pass at 320, 390 and 1280 CSS pixels. No horizontal overflow in the dialog or unexpected requests. No GitHub prompt on the applicant action. | Local Playwright width checks and screenshots, guest checks in `one-tap-smoke` |
| 33-04 | Install the test extension, select a job, answer a fact once, check documents, test manual fields and compare matching and unrelated receipts | Pass across seven scripts. 94/94 supported fixture mappings and 30/30 manual controls behaved as expected. A mismatched receipt remained unverified. The preparation script passed on isolated rerun after a timeout. | `extension`, `prepare`, `portal`, `verification`, `ats-adapters`, `real-layouts` and `applicant-extension` smoke scripts |
| 33-05 | Use the optional owner build with a simulated OAuth provider, reject an incorrect identity, forged return, expiry and disabled configuration. Exercise a valid test account | Pass. The valid case reached a matching synthetic Greenhouse confirmation in Tracker. | `owner-login-smoke.mjs` |
| 33-06 | Review files for simulated Greenhouse and Ashby forms. Change the upload or destination, omit the cover field or require verification after the click | Pass. Both file and text routes exercised. Unsafe changes stop the attempt. A challenge after a click cannot confirm a send. | `owner-documents-smoke.mjs`, `owner-documents.test.mjs`, `application-status.test.mjs` |
| 33-07 | Use the guest and owner paths, exercise question recovery, a changed approved profile, duplicates and a matching confirmation | Pass after waiting for the static build and updating an obsolete assertion for Sent · Employer confirmed. | `one-tap-smoke.mjs` |
| 33-08 | Install the built ZIP, transfer a reviewed application, fill test fields, inspect DOCX contents, complete each simulated form and transfer the receipt | Pass for Lever, Greenhouse and Ashby. Tracker retained the reviewed documents and matching receipt. No external requests. | `connected-smoke.mjs` |
| 33-09 | Tap through mobile navigation, job detail and application review across narrow viewports | Pass. 2,338 targets checked, zero issues reported by this check. | `touch-smoke.mjs` |
| 33-10 | Run the existing owner browser runner on two fixture providers, varying the form destination, declaration, response, verification stage and receipt | Pass on isolated rerun after a timeout under contention. Eight scenarios, including a wrong receipt, late check, CAPTCHA, code and validation failure. | `cloud-form-smoke.mjs` |
| 33-11 | Filter QA roles, simulate a rate limit, import public questions by choice, edit a prefilled answer and reopen the job | Pass. Drafts survived HTTP 429, eligibility stayed manual, the edit revoked approval and the reviewed description was reused. | `round-five-smoke.mjs` |

These results do not validate a real employer, HCLTech integration, live GitHub authentication, or the owner's phone. For ordinary applicants, final submission remains on the employer's form. GitHub sign-in and the private browser quota remain restricted to the designated owner.

## 0.6.32 · One-time sign-in and single Profile save

Local checks on December 30, 2026. The OAuth provider, job feed, employer form and candidate details were synthetic. The optional verification build used a separate output directory. No live credentials, owner browser or employer submission were used.

| ID | Setup and steps | Expected and observed | Evidence |
| --- | --- | --- | --- |
| OWNER-01 | Visit a forged return URL, try the wrong GitHub identity, then sign in from Apply in a clean browser. | Passed. Only the configured identity obtained access. No private code prompt, device invitation, automatic submission or scheduled activation. | `scripts/owner-login-smoke.mjs` |
| OWNER-02 | Delay PDF parsing and edit email during loading. Block the new tab, then permit it and verify. | Passed. Sign-in and Save waited for parsing. The edit and original survived. The GitHub tab had no opener. No candidate information was added to sign-in requests. | `scripts/owner-login-smoke.mjs` |
| OWNER-03 | Approve a file, attempt an invalid replacement, review the still-selected name and approve again. Save the profile, then tap one Greenhouse card and leave the site. | Passed. Replacement reset the checkbox. The default and attachment were saved together. One synthetic form received the exact original. Tracker showed Applied after confirmation. Profile fit at 390 and 1320 CSS pixels. | `scripts/owner-login-smoke.mjs` |
| OWNER-04 | Stage identical versions and different versions with the same name. Check the 20-resume limit. | Passed. The helper staged the right version without changing persistent storage. | `scripts/resume-choice.test.mjs`, all 525 Node tests passed, zero skipped |
| OWNER-05 | Sign in with a temporary upload. Choose Save details only. | Passed. The page says the resume remains temporary. No attachment, Apply authorization or queue record was stored. The same file could then be approved. | `scripts/owner-login-smoke.mjs` |
| UI-01 | Load a controlled job feed on the home page, Jobs in Canada, a selected role, dark theme and Profile. Check 320 to 1376 CSS pixels. | Passed in Chromium. Nine screenshots had no horizontal overflow and no unexpected network destinations. At 390 × 844 the verified owner saw Apply on the first synthetic Greenhouse card above the bottom navigation. | Local layout checks and optional `ONE_TAP_SHOTS` captures |
| UI-02 | Edit Tracker records and check list, board, calendar, restore, documents and duplicate handling. | Passed. Historic method strings still render as Apply. | `scripts/tracker-smoke.mjs`, `scripts/one-tap.test.mjs` |
| EXT-01 | Load the paired extension in a clean test profile and run simulated Lever and Workday forms. | Passed with Playwright's Chrome for Testing. System Chromium timed out waiting for the extension worker on two attempts. Browser package changed for the rerun. | `scripts/laptop-smoke.mjs` |
| UI-03 | Enter Jobs as visitor, then as an owner using controlled Greenhouse and Ashby forms. Check explicit tap, delay, cancellation, duplicate protection, missing answers, tabs, limits and history. | Passed. A queued job did not count as Applied. Employer questions stopped completion. Other portals kept manual links. | `scripts/one-tap-smoke.mjs` |
| UI-04 | Open first-run steps on a phone, restore filters, inspect a job, use direct links, drop the connection and refresh. | Passed. Local preferences, empty states, stale warnings, SDET query, employer destinations and data deletion remained intact. | `scripts/workspace-smoke.mjs`, `scripts/direct-smoke.mjs`, `scripts/updates-smoke.mjs` |
| UI-05 | Select QA on a 390 px screen. Check the label against its available width, filter, sort and exercise a 429 response. | Passed after fixing clipped role text by expanding selected filters onto two rows. The width assertion is unchanged. | `scripts/round-five-smoke.mjs` |
| UI-06 | Save contact details while the resume is temporary, save the resume explicitly and switch profiles. | Passed. Updated the previous generic success selector to require the more precise temporary-file notice. Persistence checks were retained. | `scripts/profile-smoke.mjs` |
| UI-07 | Audit touch layouts at 320, 390 and 768 CSS pixels and the feed disclosure, filters, detail and preparation sheet. | Passed on final build. 2,355 target checks and zero issues detected. | `scripts/touch-smoke.mjs` |
| OWNER-06 | Exhaust sign-in starts, simulate an expired one-use grant with private response text, fill all five device slots and disable site configuration. | Passed. Each failure showed the appropriate recovery advice. The UI hid the response text. No additional browser was paired and submission count stayed at one. | `scripts/owner-login-smoke.mjs` |
| SITE-01 | Run the remaining website workflows on controlled job feeds, documents, forms and sessions. | Passed. Includes review, queues, filter and lookup controls, interruption, manual steps, reset across four tabs, import/export and loading recovery. | `browser`, `review`, `autopilot`, `audit-queue`, `batch-lookup`, `watch`, `support`, `reset`, `round-three`, `studio`, `interview`, `autopilot-load` smoke scripts |
| SITE-02 | Exercise the cloud form runner on eight controlled cases. | Passed. Greenhouse and Ashby fixtures reached expected outcomes. A late human check prevented submission, and a receipt from the wrong employer was unconfirmed. CAPTCHA, verification codes and invalid fields were handled. | `scripts/cloud-form-smoke.mjs` |
| EXT-02 | Run six unpacked Chromium extension workflows on synthetic portals. | Passed. 94 of 94 supported mappings matched across six forms. Five manual fields per fixture stayed untouched. Sign-in, MFA and CAPTCHA paused correctly. | `extension`, `prepare`, `portal`, `verification`, `ats-adapters`, `real-layouts` smoke scripts |
| EXT-03 | Use the paired ZIP and check draft consent, attachments, cancellation, receipts and history. | Passed. Controlled handoffs covered Lever, Greenhouse and Ashby. The shipped partner integration remained disabled without approved employers. | `paired`, `connected`, `dispatch`, `partner-export` smoke scripts plus EXT-01 |
| OWNER-LIVE | Verify the OAuth grant on the actual owner’s browser with production configuration. | Blocked on GitHub and Cloudflare admin access. No production push or deployment. | OWNER_SIGN_IN.md |

Type check and the regular static build passed, including extension checksum and asset budgets. Production-mode compilation with the optional verification flag also passed locally. Vite reports large chunks, including the lazy-loaded document libraries. Across the local runs all 32 standard browser workflows passed (21 website, six unpacked extension and five paired or submission workflows). The additional opt-in owner sign-in workflow passed separately, for 33 in total. The normal CI command does not include the optional owner build. These are local results for 0.6.32. Physical devices, production OAuth and a real employer submission remain unverified. Fixture coverage does not establish compatibility with live employer forms.

## 0.6.31 · Application actions · local only

December 30, 2026. TypeScript passed. The static build, extension ZIP verification and asset checks passed. All 523 Node tests passed with zero skips, including eight new route and ranking cases. The local browser runs used synthetic applicants, local snapshots and controlled forms. No real application, live configuration or owner data was used.

| ID | Precondition and steps | Expected and observed | Evidence |
| --- | --- | --- | --- |
| ROUTE-01 | Compare current, stale, closed and malformed listings with an unpaired and paired browser. Sort and apply full-time filters. | Passed. Current eligible one-tap jobs lead on Recommended. Explicit ordering, source validation and employment constraints are preserved. | `scripts/job-route.test.mjs`, `scripts/employer-path.test.mjs` |
| ROUTE-02 | Open Jobs and toggle employer links. Check unpaired Greenhouse, Ashby, Lever and Workday destinations. Return to a recent job in Apply. | Passed. Open form uses the validated URL without saving documents or sending candidate data. | direct, browser |
| ROUTE-03 | Open an external listing. Prepare and approve drafts, save a local copy and reopen. | Passed. The named board link remains accessible. Himalayas links cannot be replaced. Saving cannot be mistaken for a confirmed submission. | round-three, review |
| ROUTE-04 | Reopen ready rows, download frozen documents, change views, check a conflicting record and a prior submission. | Passed. Supported destinations and documents are available. Manual handoffs do not change status. | tracker |
| ROUTE-05 | Approve synthetic setup, filter for eligible postings, queue a job, attempt a duplicate and inspect results. Use the approved development form fixtures. | Passed. Owner checks, undo, questions, duplicate protections, consent, confirmation handling and extension handoffs were retained. | one-tap, connected, partner-export |
| ROUTE-06 | Run the review queue, filter, update feeds, upload a test document and change profile. | Passed. Existing queue, mobile, review and privacy checks passed. | autopilot, workspace, touch, round-five, updates, batch-lookup, profile |
| ROUTE-07 | Use the active Vena bookmark ID in a controlled local feed at a fixed time within its 48-hour window. Search Canada for SDET at 390 and 1360 CSS pixels. Inspect the link without navigating. | Passed. The independent employer card precedes the board row and the action URL matches the exact Pinpoint form. No horizontal overflow or external request. The snapshot cutoff is hidden as a vacancy deadline. | Additional local Playwright check, plus automated expiry and identity tests in `scripts/employer-path.test.mjs` |

The 15 unique browser workflows above ran during this change. Script names correspond to `scripts/<name>-smoke.mjs`. These were targeted runs across iterations. The mobile test reported 2,303 touch target checks with zero issues. The final build also passed the local owner card check with a synthetic profile. Full CI and physical devices were outside this run. Two outdated test locators were corrected for separate source and destination links and the review label. System Chromium blocked the extension page, so the unpacked ZIP was verified using Playwright Chromium. A partner test overlapping a build saw no ZIP and was repeated with the complete build. A separate timeout opening the answer review was resolved by waiting for both DOCX files to finish preparing before clicking the disclosure. The preview fixture initially omitted the worldwide manifest entry and was corrected. No unresolved failures in this set.

Pending checks include physical iPhone Safari, production OAuth configuration and an owner-authorized real employer outcome. Pinpoint automatic submission is unavailable. No change to Auto-apply.

## 0.6.30 · Profile to direct submission

Local checks on December 30, 2026 with synthetic data. No actual provider credentials, owner pairing, employer contact, scheduled activation or production deployment.

| ID | Preconditions and action | Expected and observed result | Evidence |
| --- | --- | --- | --- |
| OWNER-01 | Optional owner build, fresh browser. Open a forged return URL, choose a wrong identity and then the permitted identity | First two rejected. Only the verified browser receives a device key. No resume or application data goes to the simulated provider. | owner-login-smoke, owner-auth.test |
| OWNER-02 | Verified browser, upload one synthetic PDF in Profile, explicitly approve and save | Browser enters Jobs with zero queued applications. No private invitation or code entry. No schedule created. | owner-login-smoke |
| OWNER-03 | Tap one synthetic Greenhouse card and close the website | Request carries byte-identical PDF, one employer form submission, confirmation in Tracker. | owner-login-smoke |
| OWNER-04 | Replay or expire a sign-in, change the account, scope or browser, try an unrelated origin, exhaust the configured limits | Invalid requests do not grant access. Rate limits and the existing device limit hold. | owner-auth.test |
| OWNER-05 | Switch profile, change contact or resume, restore different text with a reused ID, delete a bound resume | Requests stop on mismatch. Removal clears the associated private original. Standalone approval stays independent. | owner-profile.test |
| OWNER-06 | Check the verified Profile at 390 and 1320 CSS pixels | Both fit without horizontal overflow. The mobile setup puts upload and contact before profile management. | owner-login-smoke |

TypeScript passed. A clean build of the staged code verified the extension and 334 static assets. Vite warned about chunks above 500 kB. Node passed 515 of 515. Six targeted Chromium scripts passed, including the optional owner build and the eight controlled form scenarios. The other four covered the original entry path, one-tap controls, past applications, Profile switching, filters, mobile layout, Tracker and local privacy. After a final text clarification for the upload limit and approval step, the optional browser flow, TypeScript, clean build and Node tests ran again. The full cross-browser and extension matrix was outside this run.

An initial browser test used a fresh profile directory, which deliberately reloads other tabs when first saved. The cross-tab pairing regression now starts from an existing saved profile. The fresh-device test separately begins with an empty browser. The mock HTTP adapter also restores the transfer length Chromium normally computes after interception. These fixture corrections leave production request validation unchanged.

Real OAuth app setup, the owner's phone and a real employer confirmation remain unverified. The production sign-in configuration is intentionally absent.

## Prior 0.6.29 checks

December 30, 2026 · Local 0.6.29 candidate. Synthetic data only. The Chromium tests use intercepted forms and a local Worker harness. No live pairing, submission or scheduling.

| ID | Setup and action | Expected and observed result | Evidence |
| --- | --- | --- | --- |
| TAP-01 | Open the private route without an invitation, then open an invitation with Jobs in another tab | No credential field. The invitation disappears from the address bar. Connecting and saving activate the job card without reloading Jobs or sending a job. | one-tap-smoke |
| TAP-02 | Hold the first queue request and press the same Greenhouse button again | One POST, no pack editor, one 10-second undo window and no early Applied status | one-tap-smoke |
| TAP-03 | Change the local filename and close the website while the local Worker processes the approved form | Exactly one Greenhouse submit with the approved file and answers. Tracker opens directly to one confirmed application with the original filename, plus an Ashby action link. No history upload on Tracker entry. | one-tap-smoke |
| TAP-04 | Switch employer, change form destination, insert an old receipt or show a verification prompt | No send before the correct form is verified. A confirmation for a different employer stays unverified. A challenge after the click keeps the repeat guard. | cloud-form-smoke, cloud.test |
| TAP-05 | Reuse a legacy board address or change the tenant, query ID or source | Validated aliases share the existing key. Conflicting identities cannot route a job. | one-tap.test |
| TAP-06 | Fail the storage write that authorizes a replacement document | Previous file and approval are restored in the simulated failure. Turning approval off blocks submission. | one-tap.test |

The undo check now compares the queue timestamp and the scheduled alarm. The former assertion depended on performing several independent browser actions in under five seconds on a loaded machine. The product grace period is unchanged.

## Earlier responsive interface regression

December 26, 2026 · Tested on Node 24 and local Chromium. This UI change keeps the 0.6.23 extension protocol. The browser checks use controlled listings, synthetic personal information and local employer fixtures. No live applications were submitted. Public-feed visual checks replayed the existing website's job data.

| ID | Setup and action | Expected and observed | Result |
| --- | --- | --- | --- |
| AFY-UI-01 | Run `npm run typecheck`, `npm test` and `npm run build` | TypeScript passed. All 452 Node tests passed. The static budget and extension ZIP checksum passed. | Pass |
| AFY-UI-02 | Run `browser-smoke` at phone widths and open more results | Ten initial cards and twenty after one expansion. No Alpine landscape request. Search, bookmarks, PDF, DOCX and private data checks passed. | Pass |
| AFY-UI-03 | Run `updates-smoke` and `direct-smoke` | All 45 fixture matches remained reachable across batches. Source failures, recovery, portal shortcuts, document import, expired jobs and employer destinations passed. | Pass |
| AFY-UI-04 | Run `workspace-smoke` with saved local records and job fixtures | Navigation, local metrics, filtered results, job comparison, saved filters, queue and deletion passed. | Pass |
| AFY-UI-05 | Run `touch-smoke` at 320, 390 and 768 CSS pixels with reduced motion | 2,202 visible controls checked. No targets under 44 by 44 CSS pixels or reported horizontal overflow. The check counts controls per route and viewport. | Pass |
| AFY-UI-06 | Run `review-smoke` and `round-three-smoke` | Resume import, source evidence, estimated match, previews, template changes, renewed approval and tracker records passed. | Pass |
| AFY-UI-07 | Run `autopilot-smoke` with controlled postings | Queue limits, skipped and duplicate jobs, pause, refresh, approval, one-time preview, tracker and privacy checks passed. | Pass |

The desktop light and dark landscapes are 107,748 and 79,108 bytes. Each theme requests its own image above 820 CSS pixels. The locally served Latin variable font is 46,628 bytes. The phone limit controls the number of cards rendered. It does not reduce the size of each public search index. Chromium viewport tests do not establish physical phone memory usage or Safari compatibility.

Run individual checks with `node scripts/<name>.mjs` after the production build. Use `CAREERKIT_CHROMIUM` for a locally installed browser or install Chromium through Playwright. GitHub CI runs the complete website, extension and paired checks.

# CareerKit 0.6.7 · Apply on the website or from an employer tab

December 16, 2026 · Local test candidate on `careerkit/migration`, development commits `787a68c` and `ad79749`. The deployed site was left unchanged. All candidate data was synthetic. Public listing replay used static job information only.

Final regression passed all 27 distinct Chromium smoke scripts in the browser, extension and paired suites. Touch checks covered 2,265 targets with zero issues reported. The accompanying archive includes commands and actual test output in Browser-results.csv. The earlier selector failures were resolved by checking the accessible textbox name for a preliminary resume separately from a fully tailored resume. No release to a real employer workflow is recommended until authorization and validation.

| ID | Setup and action | Expected and observed | Result |
| --- | --- | --- | --- |
| CK-067-01 | Run `npm run pages:build` without deployment variables | TypeScript passed, 416 tests passed, 0 failed. Vite, extension checksum and static budget passed. 348 files in the local snapshot, largest 1,271,915 bytes. | Pass |
| CK-067-02 | Replay Canada's 03:53 UTC public snapshot at 390 and 1440 px. Inspect first page at 320 and 768 px too | One manifest and the first employer page loaded. Three pages had 116 distinct direct destinations. Portal filters returned 50 Greenhouse, 36 Ashby, 30 Lever and zero Workday. Worldwide Workday showed eight. No overflow detected. | Pass |
| CK-067-03 | Search for SDET in Canada. Apply to the first direct result, add a synthetic TXT resume | Two direct Veeva results. Both roles were title-only. Drafts, local fields and DOCX files appeared without a score. All sources contained 24 results for the same query. No outbound request. See snapshot replay and direct smoke. | Pass |
| CK-067-04 | Simulate HTTP 429, then approve a Greenhouse lookup with questions | A failed read preserved preliminary drafts. An approved second read filled supported details and exact answers, left authorization manual and reset approval on edits. Reopening a retained description made no extra read. See round-five smoke. | Pass |
| CK-067-05 | Use synthetic grants and a cross-origin employer form in a browser without extensions | Active queue review, name omission, user-initiated transfer, two DOCX files, native fields and login stop tested. No transfer on programmatic click. No application submission. Tracker remained Ready for review. See partner-export smoke and check-browser-form. | Pass |
| CK-067-06 | Start from the extension on controlled employer forms with a saved resume or incomplete job text | The local editor generated the drafts or requested missing details. A separate approval was required to fill. Standalone preparation passed on the extracted candidate ZIP using the existing public site origin too. See prepare smoke. | Pass |
| CK-067-07 | Exercise paired Greenhouse, Lever and Ashby form fixtures | Verified five selected values including an answer and two extractable DOCX files per form. Sensitive question untouched. Zero submit events before a deliberate fixture click. A separate receipt updated Tracker. See connected smoke. | Pass |
| CK-067-08 | Run the six controlled portal adapter fixtures | 94 of 94 supported mappings correct. Five manual fields per fixture were left alone. The Workday, SmartRecruiters and iCIMS fixtures enable no live tenant. See portal smoke. | Pass |
| CK-067-09 | Check release scope | Live accounts, authorization, real uploads, actual submissions and real employer receipt verification are outside this run. Mobile checks are Chromium viewport simulations. No native iOS, Android, Safari or assistive technology certification. | Blocked for live employer approval and validation |

The controlled test grants exist only in the in-memory build. The candidate has no form receiver destinations or third-party frame allowlist. The separate historical employer intake test intercepts its own synthetic request and verifies receipt behavior. The actual extension ZIP differs from the loopback ZIP only in the three origin configuration files. Never use a fresh package checksum to certify a different build.

## Previous release · CareerKit 0.6.6 employer review and delivery

December 16, 2026 · Local build on `careerkit/migration`. Feed changes at `ac3a58f` and application changes at `cc95e01`. No deployment or employer outreach. **Do not activate live automated submission.** The production approval lists remain empty. The selected integration has only been exercised on controlled destinations.

## Run details

- Baseline at `f58af91` passed 379 Node cases. Final local checks ran TypeScript, Node tests, the Vite website and extension builds, checksum verification and static budgets. 390 Node cases passed, with zero skipped or failed. The output has 348 files and a largest individual asset of 1,271,915 bytes. Vite retains the large-chunk advisory for document tooling.
- Local ZIP SHA-256 `3a3b280c4c0cd4b8775be3b8e3641624edc1ebed69ccab8d1f0a54fbeb40ceed`. The tested ZIP pairs only with `http://127.0.0.1:4173` and its default extension connection policy is closed. The pilot harness injects a reserved employer into its own disposable test copy and intercepts all HTTP requests. It never changes the release approval lists.
- The initial 27 Chromium checks passed before interruption hardening. After recovery and reset handling changed, the rebuilt site and packaged extension passed all 27 scripts again. Browser tests used isolated Chromium and synthetic applicants. All six portal fixtures correctly handled 94 supported fields and left the 30 manual fields alone. The touch suite checked 2,190 targets in the final run and found no issues.
- Live comparison used two unauthenticated public GETs for the manifest and the Canada index. The SDET search and filtering took place locally. No portal submission, real profile, personally identifying data, mailbox, employer login, paid account or external AI was involved.

| ID | Preconditions and action | Expected and observed result | Evidence and disposition |
| --- | --- | --- | --- |
| PIL-01 | Read the December 16 03:53 UTC public snapshot, then run the local SDET matcher with Canada and Any time, applying expiry and publication limits. | 24 matching records. Only two direct roles, both Veeva on Lever and both metadata-only. Zero direct full descriptions. No inference about openings outside this coverage. | Public feed audit. High impact coverage limitation remains open. |
| PIL-02 | Inject complete, empty, malformed, unapproved, duplicate, expired and future-dated controlled employer catalogs. | Valid records normalize to exact HTTPS job paths. A valid empty snapshot retires jobs. Incomplete or unapproved data fails closed. Missing dates stay absent. | Pass · `partner-boards.test.mjs`, `employer-source.test.mjs`. |
| PIL-03 | Restore a verified release with both withdrawn and unrelated jobs. Change the hash or link and retry. | Retired rows and related metadata are removed, current listings retain timestamps, invalid rows or changed hashes block publication. An early validation-order regression reported a hash error for an invalid URL. URL validation was restored before comparing the complete hash. | Pass · `retire-board.test.mjs`, `discovery.test.mjs`. Resolved. |
| PIL-04 | Load eight synthetic job records in the public index and detail page. Rank in the actual worker and open the only eligible review. | Exactly one correct job entered review. A display-only grant, changed ID, false publisher, truncated requirements, closed listing, query string and conflicting ATS alias could not enable a handoff. | Pass · `partner-export-smoke.mjs`. High impact queue disconnect resolved locally. |
| PIL-05 | Review documents and answers, edit the letter, approve again and open the paired extension. Try claiming the same packet twice. | Editing revoked approval. Exactly one extension page could claim the minimized packet. No file download, preselected consent, answer bank or pre-approval employer requests. | Pass · `bridge.test.mjs`, `partner-export-smoke.mjs`. |
| PIL-06 | Reopen Tracker after navigating away. Compare the recovered file with the original. Try recovering an edited, unverified, confirmed or mismatched record. | Same private file and original ID. Ineligible records cannot recover a file. No Tracker duplicate, slot reset or automatic replay. | Pass · `partner-export.test.mjs`, `partner-export-smoke.mjs`. Interruption recovery added. |
| PIL-07 | Authorize one controlled application and inspect the simulated receiver. Import a mismatched receipt, then import the genuine fixture result. | Exactly one availability GET and one POST after consent. Contact details and the two expected DOCX files matched. The mismatched ID was rejected. Only the matching receipt advanced Tracker to Applied. | Pass · `partner-export-smoke.mjs`. No real traffic. |
| PIL-08 | Simulate human verification, rate limits, failed checks, uncertain acceptance, restarts, duplicates, pause, stop and data erasure. | Protected jobs stayed manual. Uncertain attempts stayed unverified. No automated retry. Consent and expiry checks remained independent of a site click. | Pass · `employer.test.mjs`, `dispatch-smoke.mjs`, `verification-smoke.mjs`. The precise millisecond of a reset during the initial draft claim has code review coverage only. |
| PIL-09 | Exercise the active-tab reader on labeled, ambiguous and hidden Lever sections. Run controlled Lever, Greenhouse and Ashby document and form handoffs. | Prefer an unambiguous visible description. Ignore unrelated sections. Unsupported or ambiguous pages require manual review. | Pass · `prepare-smoke.mjs`, `connected-smoke.mjs`. Live layouts unverified. |
| PIL-10 | Check available evidence of permission, employer-side deduplication and acceptance in an approved sandbox. | No grant or staging tenant available. No request made to any employer. | Blocked · [pilot checklist](EMPLOYER_PILOT.md). Required before enabling any real destination. |

Reproduce with Node 24, installed dependencies and Playwright Chromium. Run `npm run typecheck`, `npm test`, `npm run build`, `npm run test:browser`, `npm run test:extension` and `npm run test:paired`. Keep the loopback pairing for these tests. Supported mobile devices, screen readers and actual hiring systems remain outside the evidence.

### Final Chromium runs

Each script below runs from `scripts/`. Durations are elapsed seconds rounded to the local runner clock. The scripts' assertions and controlled inputs define the exact checks. The developer bundle includes a CSV with the captured results.

| ID | Playwright script | Result | Elapsed |
| --- | --- | --- | --- |
| CK-066-01 | `ats-adapters-smoke.mjs` | PASS | 4s |
| CK-066-02 | `audit-queue-smoke.mjs` | PASS | 9s |
| CK-066-03 | `autopilot-smoke.mjs` | PASS | 16s |
| CK-066-04 | `autopilot-load-smoke.mjs` | PASS | 5s |
| CK-066-05 | `browser-smoke.mjs` | PASS | 11s |
| CK-066-06 | `connected-smoke.mjs` | PASS | 43s |
| CK-066-07 | `direct-smoke.mjs` | PASS | 6s |
| CK-066-08 | `dispatch-smoke.mjs` | PASS | 11s |
| CK-066-09 | `extension-smoke.mjs` | PASS | 13s |
| CK-066-10 | `interview-smoke.mjs` | PASS | 4s |
| CK-066-11 | `paired-smoke.mjs` | PASS | 16s |
| CK-066-12 | `partner-export-smoke.mjs` | PASS | 25s |
| CK-066-13 | `portal-smoke.mjs` | PASS | 39s |
| CK-066-14 | `prepare-smoke.mjs` | PASS | 10s |
| CK-066-15 | `profile-smoke.mjs` | PASS | 13s |
| CK-066-16 | `reset-smoke.mjs` | PASS | 9s |
| CK-066-17 | `review-smoke.mjs` | PASS | 7s |
| CK-066-18 | `round-five-smoke.mjs` | PASS | 3s |
| CK-066-19 | `round-three-smoke.mjs` | PASS | 6s |
| CK-066-20 | `studio-smoke.mjs` | PASS | 5s |
| CK-066-21 | `support-smoke.mjs` | PASS | 7s |
| CK-066-22 | `touch-smoke.mjs` | PASS | 36s |
| CK-066-23 | `tracker-smoke.mjs` | PASS | 14s |
| CK-066-24 | `updates-smoke.mjs` | PASS | 14s |
| CK-066-25 | `verification-smoke.mjs` | PASS | 25s |
| CK-066-26 | `watch-smoke.mjs` | PASS | 6s |
| CK-066-27 | `workspace-smoke.mjs` | PASS | 17s |

## Previous release · 0.6.5

## December 15 audit retest · December 16, 2026

**Recommendation** — release the tested search, local preparation, review and Tracker changes. Keep automated employer delivery disabled. Neither a public posting, an exported packet nor a controlled receipt establishes live portal authorization.

The baseline at `c1394c8` passed 355 Node tests. Application revision `1fae90a` passed TypeScript, 379 Node cases, all 27 unique Playwright scripts, extension checksum and static limits. Local build produced 348 files with a largest asset of 1,271,915 bytes. The lockfile audit reported zero known vulnerabilities. Document libraries still trigger a chunk size warning. Chromium used isolated contexts with synthetic applicant data. No live employer, account, credential, inbox or real application was used.

| ID and severity | Preconditions and steps | Expected and observed | Result and evidence |
| --- | --- | --- | --- |
| QA-01 · High | Run the role filter and keyword expansion on factory, packaging, hardware, marketing, QA engineering and SDET records. Combine SDET with Canada and Full-time. | Negative examples excluded from software QA. Strict filters, original query, saved region and pagination count retained. Unconfirmed hours require opt-in. | Passed · audit-precision, updates, workspace, round-five |
| QA-02 · High | Simulate invalid source rows, closed jobs, duplicate metadata, throttling and incomplete refreshes. | Valid duplicate descriptions survive. Invalid subsets isolated under a bounded threshold. Last-good data and retry time retained on failure. | Passed · source-health, jobtech, updates |
| QA-03 · High | Import and drop a synthetic TXT, select a default in the queue, change modes, reload and edit in a second tab. | Default follows the profile. Temporary text and edits survive a competing save without silent persistence. Older records remain usable. | Passed · resume-choice, profile, round-five, reset |
| QA-04 · High | Reconstruct a 305-character one-paragraph QA resume and Acme Test Corp posting. | A 329-character revision and 250-word letter. Five of seven evidenced terms and 71% estimate. Unsupported TypeScript and REST API omitted. Original audit input was unavailable. | Passed on reconstruction · audit-tailoring, studio and browser replay |
| QA-05 · High | Use seven metadata-only roles, a duplicate, a factory title and an external listing. Load one intercepted Greenhouse job. | Seven pending rows, zero spurious matches. Explicit action reads one description, shows score and drafts, and binds a single pick to this tab. Dry run and pause prevent reads. | Passed · audit-queue, round-five |
| QA-06 · High | Score complete roles at different thresholds. Change modes, view from a second tab, pause and advance the local clock. | Up to five misses with terms. Mode changes preserve the active revision. Observer displays active ownership without seeing unsaved text. Hidden recheck requires opt-in. | Passed · audit-queue, autopilot, watch |
| QA-07 · Critical | Review the packet, remove an answer, export again and try to reuse a changed record. Check another tab for updates. | One budget reservation, no charge for standalone file downloads, changed or uncertain records blocked, no premature submission. | Passed · handoff, watch, browser, connected |
| QA-08 · Critical | Install the ZIP and try practice. Exercise Greenhouse, Lever and Ashby from a supported job to a synthetic receipt. | Five sample fields and untouched consent in practice. Three reviewed handoffs with exact DOCX documents, answers and matching receipts. Six fixture families separately passed 94/94 supported controls, 30 manual fields untouched. | Passed · paired, connected, portal, ats-adapters |
| QA-09 · High | Try verification, sign-in, interruptions, retry caps and unapproved delivery. | Paused for user action, no bypass and no repeated send. A dedicated isolated employer protocol fixture is the only approved test recipient. | Passed · verification, extension, prepare, dispatch, partner-export |
| QA-10 · Medium | Test /matches and /applications with and without trailing slash, narrow screens, navigation, PDF and DOCX, lists, calendar, role presets, backup and reset. | Canonical pages reachable, controls usable and local workflows intact. | Passed · browser, workspace, touch, tracker, interview, support, direct, review, round-three, autopilot-load |

**Remote regression follow-up.** [The first CI run](https://github.com/madhukambampati/job-agent/actions/runs/49719925283) caught overflow during a desktop-to-mobile resize at 320px. With DejaVu Sans and a delayed navigation swap, the desktop theme control reached 332px. An immediate CSS breakpoint removed the excess width. Rebuilt and reran the support regression with both a delayed switch and settled widths. All measured 320px in the reproduction. The audit download includes the final workflow result separately.

**Feed limitation.** Replaying the public 03:53 UTC index with the updated software QA filter yielded zero scorable direct vacancies at both 70% and 40%. The queue identified 34 individual openings requiring text worldwide and six in Canada. Eight worldwide supported an individual Greenhouse request. Two Canadian SDET openings pointed to Lever. The specific Sphinx Defense posting was absent. No employer page was contacted during this evaluation. A later refresh can change all these counts.

**Corrections during testing.** The connected fixture used an ambiguous Country label and an intermediate browser script redeclared a review variable. Both tests were corrected, then passed in the complete rerun. A second tab could show Paused during a live check. The observer now follows the owner’s activity lease. Physical iOS/Android, native Safari, screen readers, public extension distribution, live CAPTCHA and real submission remain unverified or blocked. See the [feature matrix](FEATURE_MATRIX.md).

## Previous release · 0.6.4

## Direct ATS and Round 5 follow-up · December 16, 2026

**Release recommendation** — ship the direct-link search, local preparation, user-reviewed assistance and Tracker changes. Keep live unattended delivery disabled. No real application, account, production form, inbox or employer credential was used.

The baseline at `58dff07` passed 310 tests. `npm run pages:build` passed TypeScript, 355 Node cases, the production build, extension integrity and the asset budget. The four package test commands cover 26 unique Chromium scripts including the nested submission checks. The overnight-style startup check uses an intercepted slow or failed script. `npm audit` returned zero known vulnerabilities. Fixtures use synthetic applicants, intercepted requests and isolated employer pages.

| ID and severity | Preconditions and steps | Expected and actual | Evidence and disposition |
| --- | --- | --- | --- |
| DA-01 · High | Select a board-only job, save drafts, restore legacy records and try the direct filter. | No aggregator Apply, deferred queue entry, external launch or daily charge. The source remains available for attribution. | Passed · ats-url, direct, round-three, tracker-progress |
| DA-02 · High | Use the paired build and intercepted Lever, Greenhouse and Ashby posting, form and receipt pages. Load the JD with permission, check the score and approve revised documents. | Contacts and approved answers filled. The actual DOCX text matches each draft even with another resume saved. Overlay and pending state precede the applicant gesture and matching receipt. Earlier employer expiry takes precedence. | Passed · connected, paired |
| DA-03 · High | Run controlled forms with known answers, changed controls, legal questions, uploads and a changed employer job. | 94/94 supported mappings across six fixtures. All 30 manual fields stayed untouched. Three no-write retries followed by a stop. No automatic retry of partial writes. | Passed · portal, ats-attempts |
| DA-04 · High | Pause controlled Workday, SmartRecruiters and iCIMS steps at account and verification prompts, including nested and accessible labels. | Paused before reading values. The user completes the step before rechecking. File and screening checks resume only on reviewed fixture steps. | Passed · ats-adapters, verification, prepare |
| DA-05 · High | Import duplicate vacancy aliases, restore a paused queue, change requisition, test daily and interview stops and uncertain results. | No repeated opening of guarded aliases. No automatic retry or false submission. Applicant-picked descriptions bind to the job in tab storage and clear on removal. | Passed · extension, workspace, autopilot, watch |
| DA-06 · High | Restore a review, send a progress update, then a stale, mismatched or valid receipt. | Only the matching current receipt advances the pending record. Progress preserves a pending state. Board records cannot reopen an application. | Passed · tracker, tracker-progress, connected |
| DA-07 · Critical | Attempt unauthorized export and use an isolated approved fixture. | Unknown routes fail closed. Only the controlled employer receives a synthetic approved transfer. Production allowlist remains empty. | Passed · dispatch, partner-export |
| R5-07 · Medium | Use a synthetic eight-year QA resume against cached public text and run compact and full scoring. | The five-year minimum, technical leadership and distributed systems gained explicit evidence. One case changed from 43/66 capped at 59% to 55/66 or 83%. Three gaps remained. All 2,122 comparisons agreed. | Passed · scoring-round-five, offline replay |
| R5-08 · Medium | Change layouts, inspect evidence and letter, recalculate and export text-based documents. | Reviewed terms stay linked to facts, recent examples take priority and changed documents require fresh approval. | Passed · tailoring-depth, letter-evidence, review, studio, browser |
| R5-09 · Medium | Combine country, role, date, employment and pay constraints. Switch between overlap and a strict range. Test expired snapshots, unknown eligibility and mobile ordering. | Pay checks respect currency and period. Current listings only in discovery. Unknown sponsorship stays unknown. No matching-role switch to a conflicting contract. | Passed · publication-window, discovery-order, round-five, updates, sponsorship-coverage |
| R5-10 · Medium | Test slow module loading, navigation, theme, clear-all, touch and checksum changes. | Loading recovers or shows a retry, no secret network transfer, restored preference behavior and checksum mismatch detected. | Passed · autopilot-load, reset, touch, support, profile, interview |

**Open gates.** The original private resume, exact Round 5 browser evidence, native mobile browsers, actual screen readers and real ATS tenants were unavailable. Live employer authorization, end-to-end Workday login, production file acceptance and unattended delivery remain unverified or unavailable. No employer-facing trial was performed. See [limitations](KNOWN_LIMITATIONS.md).

## Archived 0.6.3 report

## December 16, 2026 · Round 5

**Recommendation** — release the reviewed workflows on the existing site. Keep live automated employer submissions blocked. No applicant information was requested or sent. All candidate examples used synthetic inputs. No live employer application was attempted.

Baseline at `53b6daa` passed 289 tests. The updated `npm run pages:build` passed type checking, **310/310 Node tests**, the static asset budget and the unpacked extension ZIP checksum check. The local build served by `scripts/local-preview.py` passed **25/25 Chromium scripts** from the browser, extension, pairing and submission suites, including 2,163 touch-target checks with zero flagged issues. The build used Node 24. The review included desktop and phone viewports.

| Test ID and impact | Setup and steps | Expected and observed result | Evidence and resolution |
| --- | --- | --- | --- |
| R5-01 · high | Select a synthetic Canadian Greenhouse listing with a resume, approve a single lookup, intercept a 429 and try again with a matching response. | No lookup on load or synthetic click. A throttled lookup retains manual entry. The next approved GET generates a score and both drafts with review unchecked. No marker, cookie, referrer or application POST. | Passed `greenhouse.test` and `round-five-smoke`. Live employer responses remain unverified. |
| R5-02 · medium | Set the minimum to 70% and use a synthetic profile scoring 68%. Pause, resume and request the one-time preview. | The best checked result names its gap. The preview does not store waiting IDs, open an employer link or enable transfer. The next normal check stays at 70%. | Passed `autopilot.test` and `autopilot-smoke`. |
| R5-03 · medium | Score an SDET description including an invitation, product copy, mandatory skills and unrecognized requirements. | The invitation and a customer service platform do not become skills. Real mandatory gaps still count and prose is available for review. Benefits and section headings are excluded. | Passed `skill-context.test`. |
| R5-04 · medium | Score and tailor a resume mentioning manual and automated test cases. | Both categories get evidence without a generic test cases skills line. Negative examples stay uncredited. | Passed `skill-context.test`. |
| R5-05 · high | Filter to QA with a newer marketing job, an unscored job and an older high-scoring role on another page. Toggle sorting. | Highest score first, date order selectable, no invented score for missing descriptions. The first mobile card initially lost its percentage on a later page. Fixed and retested. | Passed `match-index.test`, `round-five-smoke` and `updates-smoke`. The paginated retry check explicitly selects date order. |
| R5-06 · medium | Delay a route module past six seconds, then fail a separate load. | Slow download offers recovery and continues on arrival. An aborted import leaves navigation available. User-initiated reload restores saved preferences. | Passed `autopilot-load-smoke`. The original network failure remains unconfirmed. |

### Additional evidence

- The previous live site opened Autopilot in six fresh Chromium contexts in 548–747 ms on this network. A controlled delay reproduced the loading screen. A blocked module previously removed the workspace. This does not establish the cause of the original cloud browser stall.
- An offline comparison of **2,122** cached public descriptions with a synthetic QA resume found zero differences between the compact score and full description score. This checks implementation consistency. It cannot validate a particular employer’s decisions.
- All 73 Greenhouse identifiers in the cached Canadian sample met the local identity gate. These were offline checks only. They establish no live listing count, API availability or permission to submit.
- An initial browser regression expected paginated results while the newly selected resume enabled a regional match sort. The test now explicitly selects date order to exercise paginated recovery. The new match test independently verifies ordering across pages.
- Native devices, assistive technology, the reporter’s particular resume and cloud connection and real employer integrations remain outside verified coverage. See [limitations](KNOWN_LIMITATIONS.md).

## Archived 0.6.2 report

## December 16, 2026 · Round 4

**Recommendation — supervised workflows only.** Use synthetic applicants and controlled portals. No application was sent to an employer. The supplied retest describes a personal PDF and evidence directory that were unavailable for a direct replay. No particular personal score, count of edits or page count is guaranteed.

Baseline at `74e75c9` passed 261 Node checks. A clean archive of `0b5dfce` passed `npm run pages:build`, including type checking, 289 Node tests, extension checksum and static limits. The local release candidate passed all 23 Playwright scripts, covering 15 website, four extension and four paired or dispatch flows. The first browser run had a simultaneous test-server conflict on port 4298 and an obsolete direct-list order assertion. An isolated port and a description-first assertion fixed those checks. The rerun passed. For reproduction run `npm run test:browser`, `npm run test:extension`, then `npm run test:paired` sequentially with Chromium installed.

| ID · risk | Preconditions and action | Expected and observed | Resolution and evidence |
| --- | --- | --- | --- |
| R4-01 · moderate | Hand a reviewed pack to an intercepted test posting. Save Still reviewing, then record a receipt. | First save retains Ready for review, blank date and no receipt. Later confirmation records Applied. Stale updates are refused. | Passed · track-job.test, watch-smoke, autopilot-smoke |
| R4-02 · high | Search synthetic Canadian SDET roles. Filter full-time, remote, posting age and direct access. | Fresh descriptions rank first. Contract, expired and stale exclusions hold. Similar jobs keep distinct application links. | Passed · direct-smoke, result-quality.test, workspace-smoke |
| R4-03 · high | Simulate an unavailable source and a temporary 404 while a new release appears. | One same-path retry after a 404. Repeated failures preserve old results. Searches remain local. | Passed · updates-smoke, source-health.test |
| R4-04 · high | Use synthetic QA evidence with five-year requirements, alternatives, unrelated tenure and third-party statements. | Correct scope and quotations. ETL alternatives count once. A statement about others is not changed to applicant work. | Passed · scoring-evidence.test, evidence-attribution.test |
| R4-05 · moderate | Select a job from the second page, import a synthetic PDF and compare the card, detail and review. | All three initially show the same estimate. Other cards show counts instead of a second percentage. | Passed · round-three-smoke |
| R4-06 · high | Tailor supported synonyms, dates and measured results and generate a role-specific letter. | The test case gained six supported phrases and two labels. Unsupported credentials, metrics and instructions stayed out. | Passed · application.test, cover-topics.test |
| R4-07 · moderate | Import a 771-word synthetic two-page PDF with 23 detached markers and re-export the three layouts. | Two pages per template and no detached bullets. Preview, DOCX and extracted PDF retain content. Longer inputs flow beyond two pages. Template switches announce renewed review. | Passed · document-layout.test, watch-smoke |
| R4-08 · moderate | Import a two-line TXT, a synthetic cover-letter PDF and a resume with visible links and city. | Warnings appear and clear on replacement. Suggested fields require review. | Passed · profile-smoke, contact-suggestions.test, resume-warning.test |
| R4-09 · moderate | Check 16 routes and eight expanded states at widths 320, 390, 768. Measure label activation boxes for checkboxes. | Candidate run had 2,193 visible target observations and zero issues. The feed panel was unobscured. Counts can vary with rendering. | Passed · touch-smoke |
| R4-10 · low | Generate a distinct homepage, a populated and an empty worldwide collection, a sitemap and social metadata. | Populated /jobs/ has its own canonical and sitemap entry. Empty results stay unindexed. Local PNG measures 1200 × 630. | Passed · pages.test |
| R4-11 · critical | Exercise intercepted forms and synthetic submission endpoints. | 94 of 94 known supported mappings correct across six fixtures. Manual fields untouched. Public registry denies all real destinations. | Passed in fixtures only · portal-smoke, dispatch-smoke, partner-export-smoke |
| R4-12 · external | Real employer receipts, personal PDF, physical Safari, assistive technology and native print preview. | No live employer contact or device verification. | Unverified · keep real automatic delivery disabled |

The normal workflow request at `ecf45f8` refreshed the public snapshot at 00:18:58 UTC. All ten sources reported availability, including 97 Remote OK records. These are point-in-time observations. A collector event can be delayed, and a source can report an older check under its own refresh interval.

## Archived 0.6.1 test report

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
