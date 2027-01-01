# Known limitations

## 0.6.54

- Once Greenhouse has taken a file it shows only the name. The app checks that name before Submit, but it cannot read the file back from the form.

## 0.6.53

- A Greenhouse employer writes its own confirmation message. If it never says that the application was received, the result stays "unverified" and is not sent again. Check your email. This was the case for 2 of 60 public pages.
- The approved files can be downloaded for one hour, only in the tab where they were approved. After that, use Resume Studio.
- The data consent choice covers one known Greenhouse wording. Any other wording is asked.

## 0.6.52

- Ashby can show an image CAPTCHA after Submit. The service stops there and never tries to solve it. The applicant must finish that form on the employer's page.
- A cover letter is sent only when the form has a field for one. Otherwise the application stops, and it can be sent again without the letter.
- Some employers require consent to process personal data. The "privacy notices" option does not cover it. Without the separate choice added in 0.6.53, the application pauses and asks.

## 0.6.51

- The description loads only for Greenhouse and Ashby postings that are still public. The employer name in a letter can come from the job page address, such as "ExampleLabsInc". Check it before you approve.

## 0.6.50

- Jobs from the new open list carry a title, employer, place and direct link, and sometimes a salary. They have no description until one can be read from Greenhouse, so matching is based on less text.
- Only reviewed employers are included. Other companies in the open list are left out.
- Workday, SmartRecruiters and Lever jobs from this list open the employer's form. They are not automatic. Greenhouse jobs shown on an employer's own site are included when their Greenhouse number is in the link.
- Workday testing jobs without a posted date show no date.

## 0.6.49

- The wider Canadian list holds the most recent remote openings and a few technical searches, not every job on Himalayas. Applying continues on Himalayas, as its terms require. 1-tap Apply is unavailable for these jobs.
- Some of these jobs accept applicants from many countries. The card lists Canada first.

## 0.6.48

- The free public version prepares documents and answers. The applicant submits on the employer’s own form. Automatic submission is limited to the site owner.
- The redesign was checked in Chromium only. Safari and Firefox were not tested.

## 0.6.47

- **Employer questions** covers Greenhouse only, from up to five matching jobs per employer. Ashby has no public question list, so its questions appear after the first Apply. Required demographic questions and extra files are still asked per application.
- An answer that was true when saved can change. Review saved answers when your situation changes.

## 0.6.45

- **Search for hiring manager** shows the person or title a role reports to only when an open Greenhouse or Ashby posting states it. Most postings do not, and the details can be out of date. Otherwise it opens searches. It does not find an email address or send a message. LinkedIn may require sign-in.
- Reply alerts need a one-time setup on a computer and work with Gmail only. Some workplaces block personal scripts. The type is a guess from the wording. Mail in another tab, spam or an address other than the inbox is not checked. An employer that writes under a different name from an unknown domain can be missed. A receipt is matched by company name and time, not by job. If two applications at one company are uncertain, neither is updated.
- An alert is not a receipt. It never changes an application's status.

## 0.6.44 · Local only

An automatic job that is already being prepared when the owner changes, pauses or stops the plan is not sent and is not chosen again. It moves to **Needs you** with the reason. Waiting jobs are released. All 0.6.43 limits below still apply.

## 0.6.43 · Local only

The pilot web client and employer host must upgrade together. Legacy ready offers and unlabelled uploads cannot proceed. Stop older ledger writers, migrate a consistent copy and resolve old pending attempts without resending. A dispatch claim is necessary for a new receipt, but only the employer can establish provider acceptance. An existing legacy owner plan without a revision will appear paused if this code is later released. An issued request cannot be recalled.

Real provider behavior, sandbox eligibility, popup isolation on target browsers, administrator consent, hosted timing and cross-channel deduplication remain unverified. Both public pilots are disabled. See [validation gates](PILOT_CHECKLIST.md) and [Auto Apply gaps](AUTO_APPLY_GAPS.md).

## 0.6.42 · Local only

[Auto Apply practice](AUTO_APPLY_SIMULATION.md) accepts no real profiles or live job feeds. State is memory-only and advances on demand. Its mock attempts and messages have no production meaning. Ordinary ATS links remain manual. Direct employer submission and Outlook remain disabled until separately authorized pilots pass. No changes to private owner access.

## 0.6.41 · Pilot gates

- Both public integrations remain disabled. A hidden requisition or different sandbox API host cannot pass the pinned anonymous Lever metadata check. An allowed employer needs independent identity and consent checks compatible with credential-free requests.
- A verified lookup with a failed local write leaves Tracker unverified. Keep the displayed reference. Check again in the original tab before expiry or reconcile with the employer. Do not send again.
- The isolated Chromium employer and Outlook fixtures passed after the initial launch issue. They exercise stubs only. [Separate pilot validation](PILOT_CHECKLIST.md) remains necessary. The handoff tag's CI failed in the Inbox folder harness. The loopback repair passed locally. Check the release commit’s Actions result separately.

## 0.6.40 · Local validation only

- A saved handoff is a draft. Only an approved employer and a usable receipt can complete the dedicated submission path. No public employer or Outlook access is enabled. The private owner path has no new live evidence.
- Recover a lost response in the original tab while its proof and the employer’s authorization remain valid. A missing upstream receipt, altered record, expired proof or closed tab may require the employer to reconcile the attempt. Never resend to find out.
- Local duplicate guards cannot observe separate devices, erased history or applications on another platform. A shared employer ledger and cross-channel candidate check are required. A pause cannot recall a request that already left the employer host.
- Mail metadata checks reduce mix-ups but cannot verify identity. Unusual encodings and forwarded formats may require manual review or an exported message. Review queue requires a functioning local module worker. Opening a single job remains available independently.

## 0.6.39 · Release blocked for live integrations

- No employer is enabled for public sends. A Lever URL alone is insufficient. Vena, Veeva and other ordinary listings retain manual or assisted completion. Private owner flows have not been live-validated here.
- Single-job delivery requires a secure top-level tab, Web Locks, a fresh deliberate approval and working storage. A promised lookup requires session storage. A lost or expired proof, reset, revoked grant or missing durable receipt requires independent verification. Never try a second send to investigate.
- Local limits cannot follow a user across browsers or erased storage. The SQLite store deduplicates a normalized email and posting on one controlled volume. The employer must enforce cross-channel identity, limits, revocation and retention. Scanner and authorization callbacks require real employer systems.
- Outlook is disabled and tested only against fixtures. This is an on-demand import, with no continuous sync, mail send, background sign-in or automatic application status change. Gmail is a separate assessment. Hosted staging, monitoring, rollback, external authentication and live delivery remain unverified.

## 0.6.38 · Local only

- Zero public grants. Employer permission, hosting and provider validation are external. Private owner access remains separate. Ordinary Lever, Pinpoint and other portal links still require manual submission. No real acceptance, delivery or identity provider was tested.
- Receipt recovery is optional and requires a stored acceptance. Use it in the original tab before editing the record, including notes, and within 24 hours or the earlier grant expiry. An edited record, missing storage, a closed tab or a lost provider acknowledgment can require independent verification. Expired session data is removed on access or reset. Keep the attempt reference private.
- The employer's SQLite example assumes one persistent private filesystem. It deduplicates normalized emails per Lever posting. Aliases, outside intake paths, legal retention and identity policy require independent controls.
- Mail access is disabled in the default build. Microsoft grants a broad read scope. A configured session can list at most 30 headers and read at most 10 selected messages. There is no persistent sync, Gmail integration or automatic status update. Privacy filters are best effort.

## 0.6.37 · Local only

- The owner gate protects private data and limited browser time. It does not cover ordinary applicants. The private Greenhouse and Ashby browser path depends on supported form layouts, an approved setup and free quota. No live identity provider, employer or email flow was exercised.
- The Lever adapter is unconfigured. Public listings and an installed extension grant no submission rights. An employer must approve, host and validate the intake in its sandbox. It supports a simple name, email and optional phone form with resume and cover text. Custom screening, legal declarations, sign-in and verification stop it. There is no generic account creator, verification bypass or universal submit capability.
- Inbox folder selection depends on browser support. File selection remains available. Each scan reads up to 100 messages or 10 MiB among 500 top-level entries, with 1 MiB per message. Only 200 messages can be saved. Use smaller folders to reach additional mail. A category or link can be wrong.
- Microsoft sign-in is disabled by default and tested with stubs only. Optional on-demand import checks up to ten messages in Inbox or Archive. No unattended mailbox access, Gmail integration or outbound mail. Historic duplicate blocks can predate the new unverified marker.

## 0.6.36 · Local development

- No employer has granted and validated the new browser submission protocol. A mock receipt proves client behavior only. Neither a public ATS hostname nor a public job feed enables this path. An approved employer sandbox, privacy review, idempotency validation and production authorization are outstanding.
- Login, account registration, codes, human challenges and employer-specific declarations stop the public send. There is no automated sign-in or mailbox access. Existing owner verification remains private.
- Private owner confirmation currently requires recognized English acknowledgment text and a matching form transition. Localized or changed layouts can leave a genuine submission unverified. A receipt panel, an email category or a button press alone cannot justify Sent.
- The browser must be available and support secure Web Locks for an approved website send. Local duplicate records can be lost when clearing data, switching browsers or restoring old backups. An employer must enforce duplicates independently.
- Inbox processes individually selected .eml files or raw messages. It does not connect to Gmail, Outlook or an agent mailbox. Common MIME layouts are supported. Encrypted mail, attachments, bulk mailbox formats and some character sets are unsupported. Classification uses English patterns and can be wrong. Message links are local, editable and can become orphaned. A receipt copied into local storage is not tamper-proof.
- Website and browser costs are estimates. High-volume pricing, discovery licensing and commercial rollout are undecided.

## 0.6.35 · Production

- A website cannot fill another origin's form from a link. Even with the desktop extension the user must authorize the employer tab, approve field disclosure and submit there. No public employer intake is enabled. The approval for the owner's private cloud service does not cover visitors.
- An outbound Vena link authorizes no form integration. Pinpoint is manual. Veeva can offer desktop assistance on recognized Lever routes, subject to site permission and recognizable form controls. Neither live employer has been tested for filling or delivery.
- Only specific same-document receipts can be observed. A different tab, expired review, changed application, redirect or custom success screen can require manual confirmation. Unverified outcomes require investigation before retrying. Simulated tests cannot establish live permission or delivery.

## Apply in embedded browsers

The owner reported that Apply failed on 0.6.33 in the embedded browser and opened successfully in Safari. Blocking the queue module reproduces the error. The original browser's failure reason is unknown. The deployed 0.6.34 fix isolates these downloads. The owner reported successful reload, Profile to Apply navigation and queue access during rollout. Keep saved site data intact. During a partial outage the specific feature may still require a page reload after saving any edits.

## 0.6.33 · Applicant flow

- No public cloud submission. Applicants submit on the employer form. An installed, paired desktop extension can help with supported fields and uploads. The employer may require manual completion or sign-in. HCLTech has no dedicated integration. A job-board link does not identify an authorized form.
- A supported portal is not a guarantee of compatibility with a particular employer. Unknown declarations, unsupported attachment controls, CAPTCHA and codes require attention. Title-only drafts lack a full description and a match score.
- An owner-reviewed send requires an extractable approved PDF or DOCX and browser session storage. The reviewed retry needs the original tab, unchanged setup and unexpired file copy. An unsupported selected cover destination stops before submission. No changes to scheduled Auto-apply.
- Simulated forms and identity checks cannot verify live owner authentication, employer delivery or actual mobile hardware. This candidate is local only.

## Employer links · 0.6.31

- Opening an external page does not send a resume, grant permission to fill it or prove receipt. A saved review only identifies local drafts. Older Tracker records can lack a usable link. Check the employer before submitting again.
- The owner service still requires a trusted device and explicit profile approval. GitHub verification requires provider configuration. It is disabled in ordinary builds. Pinpoint has no approved automatic application integration. Manual outbound bookmarks expire after 48 hours and may close sooner.
- A Himalayas role stays on the original publisher link, even if the same employer lists a similar vacancy. Use **Employer links only** for direct routes or **1-tap jobs only** on a connected device for automatic applications.

## Private direct applications · 0.6.30 local candidate

- A public browser cannot assume the owner’s identity. The file-free option requires a dedicated GitHub OAuth app, Worker configuration and explicit opt-in. It remains disabled until the owner approves setup. A private invitation still works.
- One verified owner browser can use its own approved original file. Previously saved text cannot reconstruct it. Upload the original PDF or DOCX under 1 MB in Profile once after verification. A browser without local storage or with cookies blocked cannot complete the new verification path.
- Older standalone approvals use separately saved contact details and a file. They remain independent of Profile unless replaced explicitly. Profile-bound approvals stop working if the active identity, saved details or selected resume changes.
- The Cloudflare service can continue after successful queue admission only. Required personal questions, human checks, unavailable sites and free browser limits can stop an attempt. No real employer outcome was tested.

## Apply paths · 0.6.7 local build

- No live employer hosts the approved [browser form receiver](EMPLOYER_FORM.md). The direct ATS links open in an independent site. Without a cooperating integration, the website prepares local details and files and the applicant completes the portal manually.
- The desktop extension recognizes specific public job and form routes. Unsupported, changed, authenticated and incomplete pages may require user input. Mobile Chrome, arbitrary portals and LinkedIn Easy Apply have no verified fill support.
- A job with only a title and company cannot yield a reliable JD match. Preliminary drafts may leave the resume unchanged. Only available and permitted text can be used. Optional Greenhouse questions are a partial preview, never proof of a complete form.
- The employer may read data before submission. Both workflows require explicit review of documents and disclosure. There is no automatic portal submission or inbox access.

## Employer pilot · 0.6.6 local build

- No real employer or ATS has enabled automatic delivery. No real application, browser account, provider contract or mail access was used. The first-party feed and submission path require two independently reviewed rights. Ordinary ATS pages remain supervised.
- A paired extension review avoids a file for a single job. Multiple jobs can use a reviewed file batch. Receipt transfer to website Tracker remains user-initiated. There is no continuous search-to-submit authorization or operation with the computer off.
- A partial or ambiguous Lever description may still need manual review. Applicant-authorized page reading does not supply a reusable public job feed. No matching score can replace a missing description.
- Revocation requires an employer-side stop, a replacement deployment and checks of old assets. With no permitted jobs left, restore fails safely. Previously served copies are outside the build's control.

## December 15 audit follow-up · 0.6.5

- Some publishers license job metadata alone. Individual Greenhouse reads need network access and permission from the provider. Other direct openings may require an applicant-authorized desktop read or manual description. No bulk scraping, description republication or application route through an aggregator.
- A role can have direct openings and zero scorable jobs. Missing text is excluded from ranking. Near misses are drawn only from eligible descriptions examined during that pass. Profile suggestions require review. A short resume may remain unchanged if no safe edit is available.
- A saved default follows the active browser profile. Unsaved text is temporary. A tab may be suspended, and navigation or closing the page stops local checks. A public feed refresh is a different process. No always-on service.
- The in-site preview shows the approved packet. It cannot predict custom employer fields. The local practice form uses synthetic data, independent of live sites. No store publication or approved unattended employer endpoint. Real employer submission remains manual.

## Direct ATS release · 0.6.4

- **Prepare only** remains the public status for all six ATS families. Greenhouse, Lever and Ashby have controlled form tests and optional user-approved assistance. Forms can differ per employer. On December 25, 2026 the field scanner filled synthetic values on twelve live public forms without submitting. The complete toolbar flow was then checked on one live job per provider. Accepted uploads and submission were not exercised. Page scripts can still reject or replace values, and a resume parser on the employer page can overwrite fields. These checks cannot prove compatibility with every employer.
- Ashby has no form element to bind a receipt to, so record its outcome manually.
- Workday, SmartRecruiters and iCIMS require manual form completion. Use the employer’s own sign-in, account creation and code entry. AspirantsForYou has no mailbox or credential vault access.
- Source licenses limit job text and direct routes. A board URL alone cannot authorize a handoff. Without text, automatic scanning cannot assess evidence. A reviewed description for a picked job is restricted to its tab and posting.
- No live employer intake is enabled. Submission requires the applicant’s final action. Confirm updates from the extension to the website manually. Partial writes, browser interruptions and uncertain submissions require inspection.
- Date windows and text evidence reduce stale results and false positives. A recent feed check cannot prove an employer is hiring or offers a work permit. No private Round 5 resume was available for an exact replay.

## Round 5

- A selected Greenhouse listing needs a current supported board link. A custom employer URL, identity mismatch, provider policy, blocked CORS request, rate limit or network failure may require the extension or manual entry. Tests use controlled postings.
- The 70% default still applies. A positive near miss can be previewed once. The summary covers otherwise eligible listings checked within the five-detail-page budget. Jobs without descriptions cannot be ranked as full matches.
- Match order does not measure employer intent. The corrections address known QA phrasing. Other ambiguous text may need individual review.
- Slow route recovery requires the main application shell to have loaded. A reload loses work that has not been saved. Native iOS Safari and the reported cloud network require independent verification.

## Current workspace release

- Import suggestions require readable text. A city needs an explicit label or recognizable location suffix. PDF link targets are read only for a printed LinkedIn, GitHub, Portfolio or Website label. Short resumes and cover letters can trigger a nonblocking warning.
- Resume edits use bounded language rules with source references. Review each change and the final layout. Two pages are feasible for the tested example. Page count varies by content, fonts and template.
- A missing publication date or an old posting does not establish expiry. Highly similar openings with different requisitions remain available. Review the differences before applying.
- Scheduled events can be missed. A successful manual check of the published snapshot does not trigger collection. Inspect the source dates before relying on a listing.

- This is a local review assistant. On supported forms it can prepare answers and attachments for explicit approval. No employer integration has been validated for automatic final submission, employer account creation, credential vaulting, cross-origin resumes after authentication or background operation with the device unavailable.
- Chrome desktop extension testing uses intercepted employer pages. It cannot guarantee live tenant support. Full verification recovery depends on the original tab surviving. Browser interruptions may require manually reopening the employer page. Verification and reminders are separate on the website and extension. Optional notifications depend on OS policies.
- Candidate profiles switch local answer banks and resumes. Saved jobs, Tracker, search history and queue settings belong to the whole browser profile. Use separate browser profiles for different people. Changing profiles is not a security boundary. Local storage is quota-limited and readable by others using the same browser profile.
- The skill overlap filter and match percentage use different criteria. Missing descriptions or criteria prevent a meaningful automatic score. The full score is a local estimate only. Exact preference text and same-currency comparisons are deliberately conservative. No reliable coordinates are available for radius filters.
- Source freshness is per provider. New validation fixes take effect on the next permitted feed refresh. Dates, salary, location restrictions and schedules may be absent. Unconfirmed terms need a separate opt-in. Search does not guarantee live worldwide coverage.
- No physical device, screen reader, live operating-system alert delivery or production employer acceptance is certified. Browser emulation and controlled form fixtures do not replace those tests. The accountless workflow has no cloud backup, recovery email, backend AI or paid fallback.

## Other limits

- Direct coverage is a selection. The licensed daily datasets and Edmonton supply links and listing details without descriptions. Paste the employer text or approve a supported desktop import. These listings cannot qualify for the automatic review queue without text. Undated jobs are excluded from rolling periods. Workday links from JobTech currently cover selected employers in Sweden. Job availability, live form layouts and sign-in requirements can change.
- The deployed catalog is limited to supported sources. Production includes first-party-only Canadian Himalayas and international Remote First Jobs listings beyond the four sources in the repository snapshot. Job sources may delay posts. GitHub schedules can run late or be missed. The last successful time and stale warning refer to actual publications.
- A job board may require the original listing link. The applicant must follow the link to the employer there. A rate per hour can describe full-time work. Employment type uses source information and explicit wording. Unknown, contradictory and partial information still requires review.
- Salary filters require structured amounts and matching currencies. Explicit monthly CAD can be annualized. No foreign exchange rates or assumed hours are used.
- Tailoring and matching use English heuristics, with conservative handling of ambiguity. Standard drafts may be unchanged where evidence is inadequate. Check any inferred name and line joins before sharing. Local PDF exports are capped at 40 pages and the bundled Liberation Sans glyph set. Use DOCX for unsupported characters. Line and page breaks vary by viewer. Employer ATS behavior is unverified.
- The extension supports selected fields and native file inputs on permitted forms. Custom upload widgets, specific live portals and employer confirmation are unverified. The applicant submits. The local queue accepts manual and filtered-job imports. Receipt probes require a visible job-bound confirmation after submission in the same document. Redirects and missing markers require manual verification. A reviewed pack describes the applicant-approved snapshot. Edits made directly on a portal cannot be reconstructed.
- Optional on-device ranking requires a compatible installed Chrome model and at least two eligible examples. Model behavior was tested with stubs only. Live output quality and speed remain unverified.
- Full browser, accessibility, production portal, performance and security acceptance remain pending. Store distribution is outside this release. See PROGRESS.md for deployment status.

## Employer authorization gate · 0.6.2

The Chrome batch sender works against an intercepted employer endpoint. No employer has authorized a production integration. Job board APIs and autofill compatibility do not enable sending. No automated account access or portal submission exists. The released extension blocks employer connections and shows manual instructions. Once an employer is validated, applicants must review the documents, export eligible jobs and authorize a specific batch. A persistent browser session and open submission tab are required. Application history and interview holds in the website and extension are separate. Sync receipts intentionally. A local attempt can remain unverified even if the browser closed just before upload.
- The website no longer offers the laptop queue. Jobs already in it still finish on a connected laptop. The queue works only while Chrome is running on a connected laptop. Lever can show a human check, and the owner then finishes the filled form. Workday sign-in, dropdown lists, disclosures, review and Submit stay with the owner. Neither has been confirmed on a live employer.
- The Already applied list knows only what the owner imports, what 1-tap sent and dated Tracker records. It does not connect to other tools, so later applications made there need a new import. A title written differently is not recognized without a link. A pasted Lever or Workday link is checked by its posting only.
- Auto-apply covers Greenhouse and Ashby employers that the owner follows. It does not queue Lever or Workday jobs. With **Ask me first**, a filled form expires after 24 hours. Phone alerts are optional and were checked with a made-up push address in Chromium. Delivery through Google, Apple, Mozilla or Microsoft to a real phone is not yet checked. Pay is compared only when the employer states it in CAD for a year, month or week. A match is an estimate from keywords.
- **Fill this form** was tested on made-up pages, one real Workable form and one real Jobvite form. It is not yet checked on a real Workday, BambooHR, SmartRecruiters or iCIMS form. On Jobvite, attach the resume yourself. Lists with several levels, lists that need Enter to search, date pickers, closed web components and forms in another company's frame stay with the applicant. It recognises only jobs filled in the same extension, by page address. It does not know about applications made on a phone or another computer.
- One-tap Apply serves the owner only and covers direct Greenhouse and Ashby links, including Greenhouse forms that employers embed on their own sites. Lever refuses cloud browsers and Workday needs an account for each employer, so the owner opens those forms and can fill them with the extension. Job boards and other portals need the normal flow. Employers can require an emailed code, a human check or another file. Cloudflare's free plan allows 10 browser minutes a day. Acceptance of a cloud Submit by live employers is unverified.
- Company jobs guesses the board address from the company name. Another company can use the same address, and many employers use neither Greenhouse nor Ashby. Check the job page before applying.
