# Architecture

## 0.6.79 · Identifying an approved vacancy

A release-pinned Lever alias is an identifier. It cannot grant discovery or application rights. The Apply link reader and Jobs detail handler use the same lookup in `web/lib/lever-publication.ts`. Only a known URL selects a lookup. The browser requests the current first-party manifest, its worldwide index and one listed detail segment. The user URL, profile and documents are excluded from these requests. The ordinary unregistered path does not make this lookup.

Require one matching index row and one consistent full row, current publication and intake grants, matching website approval and an unexpired alias. A Jobs mirror must match company and title. Editing imported job details makes the flow manual. The website checks the pinned public vacancy again during both requirement reads. A bound employer adapter requires the same vacancy in the approved upload, verifies it against the configured provider posting and removes the binding field before provider dispatch. Only an employer receipt can establish provider confirmation. A changed, removed or expired binding cannot send a saved lookup proof. The tab-only proof is outside Tracker backups.

URL canonicalization identifies possible duplicates only. An alias cannot inherit a receipt or authorize a request. Apply checks prior Tracker attempts again at handoff, including earlier history on a reserved draft. The score comparison is local and never rewrites an employer attempt. Updated scores require matching identity, an unchanged Tracker snapshot, explicit user action and a qualifying unsent draft.

Tracker reads the existing local Inbox. The recruiter shortcut selects unread messages in the Recruiter category for one linked record. Opening the general Inbox clears this shortcut. After a message has been opened, the follow-up sheet can offer its sender’s display name as an unverified suggestion. The name stays out of search links. It changes a draft only on explicit selection, and only the existing manual save can add it to Tracker. No new mailbox permission or background process is involved.

The publication and transfer gates are described in [Pilot readiness](PILOT_READINESS.md). No real board, website grant or alias was added.

## 0.6.78 · Development boundaries

The public application has no connection to the three pilot handlers in `integrations/`. [Pilot readiness](PILOT_READINESS.md) describes prerequisites. The profile vault uses the validated existing profile export, PBKDF2-SHA256 with 600,000 iterations, fresh 16-byte salt, 12-byte IV, non-extractable AES-256-GCM key and an authenticated versioned header. No key or passphrase is persisted by the app. Decryption reuses the local restore review. This does not encrypt browser storage or isolate Tracker and Inbox per profile. The optional sync contract depends on a trusted session verifier and an atomic, account-isolated store. No infrastructure is configured.

The isolated Gmail adapter reuses bounded reads and MIME verification. It never creates a Gmail grant. The hiring-team request planner limits disclosure to employer domain and preset roles. The independent broker stub uses per-query approval, expiry and budget controls. No public API secrets, provider endpoints, callbacks, cookies, or CSP exceptions were added to the website.

Do not edit lookup-bound fields of an unresolved employer intake in Tracker. An attempt remains uncertain until a bound receipt verifies it. Company-only Gmail data can only suggest a manual check. Existing owner access and public partner grants remain separate.

## 0.6.43 · Authorization boundaries

- The website binds a fixed [processing label](EMPLOYER_PROTOCOL.md#processing-disclosure-from-0643) to both requirements reads and the reviewed multipart upload. The employer checks it before scanning. The [Lever ledger](LEVER_INTAKE.md) separates an invalidated slot from a dispatch claim. Its pilot wrapper verifies the receipt window again after the host finishes authorizing the read.
- The Outlook callback enforces single pickup within 30 seconds. The worker rejects clock rollback before a sign-in or selection began, copies approved message indices before asynchronous reads and checks elapsed time during responses. [Outlook](MAIL_PROVIDER.md) remains absent from the public build configuration.
- Private automatic jobs reference the specific revision of the owner's decision. They need that same active revision through preparation and reservation. The independent [offline rehearsal](AUTO_APPLY_GAPS.md) has no integration with that service.

## 0.6.42 · Isolated practice and expiring permissions

- `simulation/` has a dedicated file-only entry point. The normal website and extension do not import it. `scripts/simulate-auto.mjs` builds one HTML file outside `dist/`, substitutes an empty publication registry and rejects transport and storage APIs. Only bundled fixtures, selected settings and explicit clicks enter the in-memory reducer. The virtual clock never wakes itself. Run history stores frozen plan snapshots. Mock receipts bind to the posting and attempt. The Inbox derives messages from fixtures and cannot confirm a submission.
- `createLeverPilot` separates asynchronous policy checks from the last synchronous dispatch claim. Recheck permission before sensitive reads, reservations, dispatch and disclosure. A withdrawn permission never unlocks a retry. [Custom hosts](LEVER_INTAKE.md) must migrate their hooks before sandbox use.
- Both Outlook read phases enforce deadlines in the worker and the page. Revoked, late or incomplete batches cannot import messages. The [two pilots](PILOT_CHECKLIST.md) remain independent and disabled.

## 0.6.41 · Separate authorization, evidence and persistence

The employer pilot checks both host and read permission on admission, before reading the ledger and before releasing the result. Charge any lookup rate budget on admission only. A dispatch pause can allow authorized reconciliation. A revoked read cannot. The host must enforce revocation across all workers.

Apply and Tracker distinguish a verified lookup from a successful local write. If the proof, response and unchanged pending record match but storage is full, the applicant can keep the reference and repeat only the lookup. The pending record still blocks a duplicate. No receipt is shown for a failed proof or conflicting record.

The page, dedicated worker and Outlook callback generator share the same process-level build setting. An absent setting produces a disabled build even if Vite finds a local .env value. The default release audit still rejects integrations.

## 0.6.40 · Keeping evidence with its application

Apply and Tracker share one explicit receipt lookup. The in-page component uses the original pending row and the same tab-bound proof and Web Lock as Tracker. Neither a failed response nor a lookup dispatches an application. An extension result cannot confirm an employer-intake or private-service attempt. Manual handoff can reserve the reviewed documents alone, with limits rechecked before saving or opening. The applicant may record the outcome separately.

Canonical posting aliases and prior stages can block another attempt. Only exact matching records can supply receipt text. Private owner requests check local history again after document generation and before contacting the queue. A change to existing eligible history is detected even when the row count is constant. The upload projection stays limited to the existing history fields.

The employer-hosted pilot invalidates in-flight decisions on operator pause, checks elapsed time at the dispatch boundary and pauses on a provider metadata throttle. See [operator notes](LEVER_INTAKE.md). [Outlook](MAIL_PROVIDER.md) binds selected headers to the retrieved message in its isolated worker. Imported messages remain separate from application outcomes. The local review matcher distinguishes worker failures from retryable feed reads.

## 0.6.39 · Approval, recovery and isolation

The single-job browser flow stages the existing reviewed row in memory. It checks daily, per-company, interview and duplicate guards, stores any promised short-lived lookup proof, and writes the pending row plus reviewed files together before a single POST. Failure before dispatch stops this attempt. After dispatch a network, parsing or reservation conflict stays uncertain. There is no retry queue. The lookup can survive a note or follow-up edit, while a changed status, document fingerprint, job identity, date, attempt or receipt blocks reconciliation. The tab removes expired and orphaned proof entries on startup, on returning to the page, on Tracker storage events and periodically. The server independently enforces its expiry.

The optional [employer pilot](integrations/lever-pilot.mjs) joins the [Lever handler and operator-controlled ledger](LEVER_INTAKE.md). It keeps route authorization, candidate checks, scanning, provider access, final dispatch approval and receipt authorization with the employer. An authorization stop before a POST can allow manual completion. An ambiguous response never enables an automatic retry. The [operations guide](RELEASE_OPERATIONS.md) covers aggregates, staging and rollback.

The [Outlook worker](MAIL_PROVIDER.md) reads only a bounded selection after consent and returns sanitized message previews to the review UI. It does not give the page raw MIME or access tokens. The website holds no inbox provider configuration by default. Local import and linking remain independent of employer receipts.

## 0.6.38 · Delivery recovery and mail selection

The optional [employer adapter](LEVER_INTAKE.md) combines an independently authorized form policy with a fresh, region-specific Lever posting check. A separate employer-owned [SQLite store](integrations/lever-store.mjs) can persist an exclusive posting and candidate reservation before the provider call and a unique receipt only after acceptance. A lost provider response leaves no recoverable receipt. A lost browser response after a durable write allows a read-only check. There is no automatic second send.

On an eligible review, the browser produces two independent random UUIDs for the attempt and its proof. The latter stays in session storage with a digest of the reviewed pack and its destination for a limited lookup. Only the original tab with matching state and a current grant can initiate the check in Tracker. The employer sees the proof, the upstream ATS does not. Neither local backup nor application history exports the proof. A matching result updates the same row and its timeline. The public build has no recipients and the service is outside the applicant website and private owner Worker.

In a separately approved mail build, the Outlook worker retains message IDs and delegated access in memory. It offers up to 30 message headers for selection, fetches at most 10 selected bodies and ends after one selection. A second approval saves reviewed messages locally. Matching makes suggestions and never creates employer evidence. See [mail permissions](MAIL_PROVIDER.md) and [validation](INTEGRATION_VALIDATION.md).

## 0.6.37 · One application and its evidence

The protected job action opens the existing local document review. The selected posting, device, setup and approved file are rechecked before the queue request. The worker authenticates the device and enforces duplicates and limits. The response must identify a queued record for this reviewed application. A shared read-only observer updates the dialog, including a single batch of required answers. An explicit second approval resumes the job using its reviewed files. Polling never advances a stage on its own. Reviewed content remains subject to the existing tab lifetime, worker digest checks and deletion rules.

For private cloud receipts, the provider evidence, posting key, state and recorded time must agree. An ambiguous attempt remains blocked against duplicates and appears separately from confirmed submissions. Dashboard, job status and Tracker use the same evidence check. Historical laptop reports remain distinct. Auto Apply is unchanged.

The public website uses the separate [v2 intake](EMPLOYER_PROTOCOL.md). The [Lever implementation](LEVER_INTAKE.md) is employer-side code outside the site, private Worker and extension. It requires employer-provided access control, current posting checks, credentials, durable reservations and outcome persistence. Website grants remain empty. The employer must reserve a candidate and an attempt before forwarding any files. Missing or ambiguous evidence leaves the client reservation unverified.

The Tracker Inbox reads selected files or, only in an explicitly configured build, a single delegated [Outlook selection](MAIL_PROVIDER.md). Both enter the local MIME parser and review screen. The browser compares message identities, proposes links only for a unique match and rechecks the chosen Tracker identity before saving. No mail adapter writes application state. The bundle generator scopes additional network permissions to the generated Outlook worker only.

## Local 0.6.36 · Applicant approval and mail

An individual Jobs selection can reach the single-application intake only when a published job with full description passes the existing intake registry and an independent website grant. The release registry is empty. The build derives the connection policy from unexpired grants. Test grants exist only in an intercepted in-memory build. This path never uses the owner's session, credentials, cloud budget, extension or review queue.

The applicant selects Off, Honest or Aggressive and confirms the documents. The browser holds that exact DOCX pair during the employer check. A second trusted user action authorizes those files and the displayed fields for one posting. The browser repeats the eligibility check, compares the saved applicant state, takes a local Web Lock and checks limits and existing records. A pending Tracker entry precedes the single POST. A matching acknowledgment can update only that unchanged record. An uncertain outcome blocks retries. See [employer protocol](EMPLOYER_PROTOCOL.md).

The existing private owner's Greenhouse and Ashby flow uses a different confirmation rule. The worker verifies that the browser observed a positive receipt on the selected posting after a single Submit. The ATS and canonical URL returned from the browser must match the reserved posting. It persists a provider-specific evidence flag, never the raw page. Tracker can display the provider and the worker's UTC result timestamp. Existing historical results do not acquire new evidence. The owner gate, application quota and scheduling are unchanged.

Tracker loads a bounded local message store from `careerkit:inbox`. A user-selected message becomes a text preview and a suggested category. The saved link uses the application ID. The message parser has no delivery or Tracker mutation interface. Only the applicant can change a link or review the application's outcome. The site has no access to a mailbox, mail credentials, external images or email actions.

## Applicant review and outcomes in 0.6.35

Jobs routes by exact destination and existing owner authorization. A public review can start an assisted session on an eligible direct Greenhouse, Lever or Ashby job if the matched desktop extension is available. The toolbar still needs active-tab authorization for each form. It can fill selected facts and attachments. The applicant submits on the employer site. A Pinpoint URL identifies a manual destination only. A direct outbound link alone transfers no documents.

The reviewed local snapshot stays in Tracker. The extension returns temporary progress and an optional outcome preview through the original Apply document. The user decides whether to save that result. The shared outcome validator in `web/lib/outcome-updates.mjs` checks identity, URL, evidence, chronology, and ambiguity. The inline path also compares the original frozen document pack with the current record. A mismatch leaves the record unchanged. Tracker distinguishes applicant reports, extension observations and unknown outcomes. Private job results use the exact posting key and matching job details. The private service, permission boundary, quotas and scheduled behavior are unchanged.

## Apply startup in 0.6.34

The main entry contains the single-job form, shortlist, default resume controls, answer bank and extension checksum widget. It no longer requests the drafting editor, queue, Help page or document parser on initial single-job navigation. This trades about 5 KB of compressed entry code for fewer required downloads. Choosing a file imports the parser. Choosing a job loads the editor. Opening or restoring a queue loads its own module.

Separate error boundaries keep a failed editor or queue from replacing the application page. Returning from a failed editor preserves the job fields that are still mounted. The UI distinguishes module load failures from other rendering errors without reporting error contents. No automatic reload, storage reset, submission or retry occurs.

## Application flow in 0.6.33

The Jobs card, job detail, Saved and the Apply shortlist resolve a job before choosing an action. On a public direct posting, **Apply** opens local review. A board link never becomes an application endpoint. The local review queue prepares drafts only. The optional extension receives a reviewed job and explicitly included answers through the existing job-bound bridge. It operates on the active tab after permission. Only the applicant submits ordinary forms.

The three resume modes share a deterministic document generator. Off retains source wording. Honest prioritizes supported evidence. Aggressive also reorders summary sentences, names more supported skills and can quote up to two matching work examples. Neither a mode change nor the optional ranking model creates evidence. Changing mode invalidates document approval. Imported missing factual prompts are per-draft and blank. An ambiguous, unrecognized or sensitive prompt stays on the employer form.

The private service still verifies the owner's device. The fast action uses the approved original. Review before sending parses that same file locally. Owner approval authorizes one job and the selected documents. The request rechecks the device, profile, original and destination. The optional cover uses one recognized upload or text destination. A missing or ambiguous destination stops the run. The existing size, quota, eligibility and duplicate checks remain in place.

A reviewed send keeps the exact files and per-job responses in tab session storage for questions. The review is bound to the approved setup and posting. Access expires in one hour. The Worker deletes file data after processing and checks a private document digest when continuing an unanswered or similar-title job. It rechecks the form and selected files before submission. Human checks stop automation. A challenge after a click blocks retry and produces an unverified outcome. Returning to a job shows its current status. Manual reports stay distinguishable from observed receipts.

## Application actions in 0.6.31

Jobs, Saved and the Apply shortlist use the same action component. The browser first checks the job and device in `job-route.mjs`. The owner button independently checks current setup and results before a submission. Only the existing paired service can send to an eligible Greenhouse or Ashby form. A tap authorizes one specific posting. Existing queue checks, undo, company/title warnings, approval, limits and confirmation handling apply. A fresh browser has no cloud credentials by default.

Recommended ranks eligible 1-tap jobs, employer destinations and board listings within the current group before old ones. Explicit sort and eligibility filters still apply. The `employer-path.mjs` module separates read-only employer destinations from source links. Public manual links cannot authorize uploads or enqueue jobs. For rare, independently verified outbound bookmarks the build exposes just the active IDs. The browser revalidates the exact URLs and time window locally. No dynamic URL supplied by a feed can grant Pinpoint access. See JOB_SOURCES.md.

A local draft has no authority to submit. The review sheet can open the verified destination with no saved pack. Tracker offers existing verified files on ready rows, respects prior outcomes and treats a missing or ambiguous link as a reason to look up the employer manually. External navigation never means Applied. No storage migration or private service changes.

## Public feeds and local processing

Version 6 regional indexes retain compact public match criteria and skill tags. The same browser evidence and score caps power ranking and detailed review. No search text, resume or personal ranking goes to the build. A voluntary single-posting lookup is isolated from site requests in a short-lived worker with a dedicated CSP. The website has no server proxy, account or background Greenhouse fetcher. See [Privacy](PRIVACY.md) and [source registry](JOB_SOURCES.md).

1. Public sources → bounded Node collection → normalization, deduplication and classification → immutable JSON pages and compact on-demand regional indexes → atomic manifest update → static hosting.
2. Vite/React website with Jobs, Apply and Tracker → same-origin public feeds → client-side query and optional private resume matching. React renders untrusted copy as text. Local and session storage hold deliberately saved data and local handoffs. PDF.js uses a local worker. DOCX extraction accepts only bounded document XML.
3. Chromium Manifest V3 extension → local storage in trusted contexts → approved active tab with exact origin and document binding → visible field review → isolated script that fills approved contact fields, files and letter text. The paired ZIP adds a content script for home, Jobs, Apply and Autopilot and a local, event-driven extension service worker. Neither performs scheduled collection or unattended submissions.

Hosting CSP and other headers are in `public/_headers`. The scheduled job never touches career data.

## Jobs and first visit in 0.6.28

The homepage uses Canada's compact regional index if present. It prioritizes fresh openings at the followed companies found in that index, using the same suggested companies as the private page. Unpaired visits issue no private requests. Paired visits also use the private boards described below. If Canada has no segment the first visit falls back to Worldwide. A failed cold index request can show a partial page with a warning. A failed refresh keeps the previous snapshot.

The active profile uses the existing focusCountry key plus a bounded jobPreferences object under the same careerkit namespace. Search stores country, role family, work mode, employment type, pay floor, currency and period. It does not persist typed search words. The first target title in a saved profile seeds the query. A regional link selects its named country. A different country's defaults never replace it. Explicit filters, saved searches and special landing links take precedence.

The browsing-only matchesListing wrapper groups SDET, in-test and QA automation titles. Relevance ranks only eligible rows. Fallback results are labelled separately and relax words or role family only. They never feed the review queue or change cloud matching. Publication dates, expiry and re-verification govern discovery. The 30-day warning uses publication time, never discovery time. Search excludes dated rows at 90 days and applies shorter windows to incomplete listings. Saved records and Tracker remain intact. The match explanation reads the same weighted criteria as the displayed estimate.

## Resume selection and application handoff

Jobs holds an uploaded or pasted resume in page memory. A user can save the extracted text as a named version and choose a default in site storage. Jobs selects an existing default or the only saved version. Clearing the selection affects this page. Removing a version in Apply also removes its default reference. A saved website version is independent of any original files saved in the extension.

Profile, Apply and Resume Studio ask before saving extracted text as a shared default. Declining leaves the file temporary. The profile directory, resumes and defaultResumeId retain their existing keys. Another tab's preference changes do not replace open draft documents. A 1-tap submission uses the separately approved original file and answers from private setup. The search pay floor never changes that salary answer. Ambiguous declarations and conflicting pay or notice units require review. Personal answers to a specific posting stay out of the reusable question bank.

Version 0.6.6 pairs the packaged extension to one configured site. Its isolated content script runs on the top-level routes at `/`, `/jobs/*`, `/apply/` and `/autopilot/` and checks the exact runtime origin. The extension worker validates a user-initiated request and opens a supported public posting or form. No persistent employer host access is granted. The source manifest loaded directly from `extension/` lacks these packaged registrations.

1. For a supported direct listing missing a description, the applicant can request one public posting. The extension session holds one pending request for up to ten minutes, bound to the original tab, its document and the employer tab. A separate toolbar action checks the listing and returns its visible text to the requesting sheet. Matching and drafting use the resume on the website.
2. **Open form with extension** saves the approved pack in website Tracker before attempting a local transfer. On acceptance the extension replaces its session packet, retains the public link and opens the matching form. An interrupted transfer can leave a local review without an employer submission. Field review and final employer submission remain separate user actions.
3. **Share with extension** remains a distinct one-minute transfer using `activeTab` and popup confirmation. A reviewed JSON file also works offline. Tracker accepts a separately confirmed minimal receipt on the paired route or imports a local outcome file. Reviewed website packs retain a random review ID and a SHA-256 of the base resume locally. See [autofill boundaries](AUTOFILL_ARCHITECTURE.md) and [review lifecycle](AUTOPILOT_ARCHITECTURE.md).

Find Jobs switches its Matches tab without a reload. The /matches/ and /applications/ aliases redirect to /jobs/matches/ and /application-tracker/. Apply and Autopilot use one component and a shared revisioned queue. One-job preparation, Jobs and the queue use the same opt-in default resume. An explicitly pinned version overrides the default for that queue. Never serialize temporary resume text as a preference.

The default-branch public workflow requests a build through one timestamp file on the AspirantsForYou release branch. The static Workers build restores the latest verified public snapshot and collects eligible sources independently. Public job details are split into pages of 40 records. Browsers revalidate the manifest every 15 minutes while visible, on return, after reconnection and on demand. A newer page and any required regional index load together before the results change. Open applications retain their drafts. The refresh button checks for a published snapshot and never calls a provider or requests a build.

Version 6 applies [discovery windows](JOB_SOURCES.md#version-6-discovery-windows) before deduplication. A dated description ages out seven days after verification or 90 days after publication, whichever comes first. Links without text use 48 hours and 30 days. Undated jobs require verification within 48 hours. Known closures and earlier deadlines take precedence. The manifest stores expiry counts for source health. Browser results and queue eligibility recheck those dates locally, including when a refresh fails. Reindexing preserves provider timestamps and immutable prior pages. No discovery cleanup removes saved jobs or application history.

## Direct employer routing

Scheduled builds ingest licensed public datasets separately from job-board feeds. Each row preserves `applyUrl` for attribution. [The source resolver](scripts/ats-url.mjs) derives `atsUrl` from a validated source, tenant, requisition and public URL before the build computes the release digest. The browser repeats this check on full and compact records. Legacy rows can omit `atsUrl`. Restore and runtime checks reject a conflicting value. A manual link passes a separate route check and cannot override a feed record. The collector neither follows redirects nor extracts navigation instructions from descriptions.

Greenhouse, Lever and Ashby have recognized form paths. Workday, SmartRecruiters and iCIMS have public posting paths for manual completion. See the [portal matrix](AUTOFILL_ARCHITECTURE.md#direct-ats-routes) for coverage and limits. Source credits remain available separately. External listings can be saved and used for document preparation. They never become Apply destinations or Autopilot candidates. Search and filtering run locally. The optional `#direct` fragment selects the direct view without carrying a query.

A direct opening can carry metadata only. Without a description the public review can offer a title-only draft. It cannot justify a match score or automatic queue ranking. The applicant can follow the public posting, paste its text, request a supported Greenhouse lookup or approve a one-time active-tab import. A user-approved import and a field review are separate operations. A retained ATS path constrains the form to the same origin, tenant and requisition. Only matched reviews can receive extension updates in the website Tracker.

## Local Auto Apply

Jobs can open the queue in the same document to keep a selected resume in memory. Without a selected resume it passes filters once to Apply through session storage. The dedicated Autopilot route can resume a locally stored queue. The main thread fetches the same public regional files used by Jobs. A dedicated browser worker ranks eligible direct jobs with descriptions and prepares bounded drafts in memory. Review is local, version-specific and revocable. There is no remote application queue, MCP connection or background form submission. See [Auto Apply](AUTOPILOT_ARCHITECTURE.md).

The applicant can also pick up to ten current direct listings for review. The site checks the latest regional index and corresponding detail page for matching identity, eligibility and destination when reopening a pick. A description explicitly added to a pick stays in tab session storage for at most 24 hours, subject to earlier discovery and posting limits. The persistent pick stores an opaque reference. Neither the saved text nor the pick supplies a navigation address.

## Local reminders

Website Settings controls count-based Tracker reminders while a site tab is visible. Scheduled queue summaries have their own switch. The optional Chrome notification permission belongs to the extension and is requested from its options page. Local verification reminders and the toolbar badge work independently of desktop notification delivery. None of these mechanisms runs unattended employer applications.

## Approved employer intake

The static website and the packaged extension share a validated, source-controlled [employer list](extension/partners.mjs). The list is empty in 0.6.6. Recognizing an ATS posting grants no submission permission. A supported public job would require an exact approved company and HTTPS path. The website creates a matching Tracker record before opening a private paired review or downloading a reviewed file. Public discovery requires an independent, unexpired publisher approval. The ATS resolver never treats an approved intake as a form. The extension can import one to ten files into its own page. Only an explicit selection, a checked authorization and a trusted confirmation start delivery. Approval lives for one run of at most ten minutes.

The browser coordinates the batch with a single-run Web Lock. Individual attempts use the same storage lock and counters as assisted reviews. A one-use employer check precedes a durable unverified reservation. The network call occurs outside the storage lock. A matching HTTP 201 receipt promotes only that exact attempt. The extension and website reconcile through an explicit outcome export or a selected paired receipt. No automatic submission loop, tenant credential, scheduler or remote worker is added to AspirantsForYou.

## Private one-tap Apply

`cloud/worker.mjs` handles `/cloud/*` only. A paired device sends one validated job with the resume and answers. A SQLite Durable Object stores it, waits 10 seconds for an undo, and runs one browser at a time through the `BROWSER` binding. `cloud/form.mjs` reads the form, decides answers from saved values, uploads the resume and fills the fields. It reads the form again after each pass, up to four times, so a question revealed by an answer is filled or returned to the owner. With `showForm` the script also reports the values the page holds. The browser closes, the job waits as `review` with a digest of those rows, and `POST /cloud/jobs/<id>/approve` must name that digest. The form is then filled again. A different result returns to `review`. With `showForm`, a form with missing answers is also held, unless it needs another file. `POST /cloud/jobs/<id>/answer` must answer exactly the questions listed, and the same files continue. Waiting data expires after 24 hours. Auto-apply jobs use the same hold unless the plan has `ask:false`. `cloud/push.mjs` sends a VAPID-signed empty message to each device in `alert:` when a job starts to wait for the owner. It accepts only known push hosts, and a failure never changes a job. A second script presses Submit after the queue records the attempt. The queue deletes the personal data at the first outcome and keeps the job link, title, status and unanswered question text for 30 days, plus the job key that prevents a second application.

### Owner verification and Profile in 0.6.32

A private device key still protects the owner’s history, forms and free browser allowance. The default invitation path strips the URL fragment immediately and keeps the invitation in memory. It exchanges the invitation only on explicit Profile activation. A paired device can create a single-use invitation that expires after ten minutes.

A separate, opt-in [GitHub owner verification path](OWNER_SIGN_IN.md) removes the invitation requirement for a new browser. Both the optional build control and the Worker configuration are off by default. The Worker validates a one-use browser challenge, the OAuth response and the configured numeric account ID before a browser can redeem a short-lived grant for a device key. No OAuth token enters site storage. The provider never receives job details or documents. Public browsing and reviewed preparation are independent of this option.

The visible label is Apply. The internal `/one-tap/` route, storage keys and existing Tracker method strings are stable. The Jobs list distinguishes the optional matching resume from the original file approved in Profile. Choosing a matching resume alone cannot change what is sent.

When enabled, both Profile and Apply offer GitHub verification. An eligible job can bookmark the posting before verification. A clean page returns in the same tab. A Profile with a draft or original file uses a second tab with the opener removed before navigation. Only a return hint and short-lived expiry are added to session storage. The original tab observes device activation through the existing same-origin storage listener. A blocked tab cannot discard the draft. The callback cannot enable submission.

Profile takes the original PDF or DOCX from the same successful import used to set the default text. A verified owner can stage both in memory and approve a single profile save. Selecting a different resume or pasting text invalidates the pending file. Private activation needs explicit consent. The file, approved answers and local binding are saved in this browser. Backup imports cannot authorize an application. The binding checks the active profile and version, local change checksums and approved fields before each direct request. Local change detection is separate from server authorization. The previous standalone approval remains separate until the owner chooses a Profile replacement. Direct setup does not sync a new scheduled configuration, activate Auto-apply or queue a submission. A pending selection is revalidated for a deliberate tap.

### Direct submission and results in 0.6.29

For an eligible, verified posting, the card and detail pane share one pending action per posting key. Approved contact details, answers and the original file come from the existing device setup. The owner’s tap queues that job directly. Scheduled Auto-apply remains independent. Verified legacy Greenhouse board paths can use the existing fixed embedded form with the same tenant and numeric ID. An inconsistent query ID, credentials, unexpected query or different host cannot grant that route.

Browser Run rechecks the destination before sending personal data and before Submit. The same prepared form must be present without a human check. A receipt must belong to the selected posting. Uncertain outcomes remain unverified. The browser records the submitted filename locally at queue admission, so changing the default later cannot relabel that application.

Jobs, 1-tap and Tracker use a shared status observer per page. It checks when opened and on returning, then polls while work is active and the tab is visible. Status checks never replay an application. Tracker reads outcomes without uploading Tracker history. Confirmed outcomes use the service completion date. An older status response cannot erase a newer submission.

A paired device can ask `/cloud/posting` for the title and plain-text description of one posting it is reviewing. `cloud/posting.mjs` accepts only links that 1-tap Apply accepts, matches the posting ID and stores nothing.

A paired device can also ask `/cloud/board` for one employer's public job list. `cloud/boards.mjs` allows two fixed API hosts, refuses redirects, bounds size and time, and returns bounded listing fields without storing the response. Explicit work mode, employment type and a single unambiguous pay range can be used for search. Greenhouse edit dates remain available to the unchanged scheduling logic. They never serve as publication dates in browsing.

On paired devices, Jobs requests the followed boards at most three at a time. Changing search words or region reuses the same in-memory results. Reopening Jobs or checking for updates requests current data. Board lookups send the board identifier and provider. Existing paired history sync is separate. Public search and successful boards survive other board failures. Browsing on Jobs does not mark openings seen on the 1-tap page or modify the Auto-apply schedule.

Only same-provider, same-tenant Greenhouse and Ashby forms enter the paired search results. The merge uses the exact requisition and board key. It keeps public provenance intact, including original dates, and rechecks combined hours on detail load. Private-only records carry an in-memory identity for up to 30 minutes. Reopening Saved or Recently viewed requires a fresh matching board result to restore that identity. Private results never enter public feed files or the local review queue.

Profile, Jobs and the 1-tap Jobs tab share the saved role, first target title, country, work mode, hours and pay filters. Overrides on the private tab last for that view only. Missing hours, mode or pay can be reviewed separately. Known conflicts stay excluded. Matching search preferences cannot authorize a submission or reinterpret a salary expectation.

Choosing **Complete profile** or **Site owner · Enable Apply** on an eligible card stores a 30-minute posting reference in this tab. It contains the employer and job identifiers plus a board or region, with no answers, resume, or destination URL. Once setup succeeds, the site checks the current regional index or the followed board again. A closed, expired, unavailable or mismatched target cannot be sent from the selection. A new deliberate tap is required, with the normal duplicate and history checks.

Auto-apply runs in the same Durable Object. Its alarm reads up to four employer lists per step, finishes a check every three hours, and queues matches from `cloud/match.mjs` through the same validation, duplicate and submit rules as a tap. The website preview calls the same matcher. Optional limits leave out only known mismatches. A lowest match reads up to 10 new descriptions a check and keeps the scores for the current resume text. Each finished check adds one row of counts, up to 30.

`cloud/history.mjs` holds the duplicate rules. It turns every known address of a posting into one key and compares normalized company and title pairs, using the board or tenant name as a second company name. The list is one bounded value in the Durable Object, served by `/cloud/history`. `GET /cloud/jobs` returns its version, so a device downloads the list only after a change. The Worker checks it before queuing, when auto-apply chooses jobs, and again before Submit when a pasted link had no title.

Website cards open verified Lever and Workday links manually. The site never queues them for cloud or laptop submission. The legacy extension code remains isolated from these actions. `extension/laptop.mjs` wakes once a minute, claims one job from `/cloud/laptop/next`, runs the form reader shared with the cloud service in `extension/form-reader.mjs`, and reports each state to `/cloud/laptop/<id>`. It announces a Submit before pressing it, so a lost laptop ends as unconfirmed and is never repeated. A laptop that is silent for 20 minutes loses its turn. These calls accept a Chrome extension origin and still need a paired device key. No CORS headers are returned.
