# Privacy

## 0.6.39 · Boundaries for an approved pilot

An applicant approves one posting, shown answers and reviewed documents. A public listing cannot grant submission rights. The approved employer would receive those files, fields, an attempt identifier and an optional lookup proof directly. The employer can retain a private deduplication record. The Lever adapter forwards the resume and cover letter text. No website API receives this pack. The existing paired owner service is a separate exception.

A receipt check carries the job and approval identifiers, attempt and proof to the same authorized employer. Never put that proof in a URL, local backup or log. The proof stays in the tab session for up to 24 hours and can disappear sooner. Delivery guards must remain effective on the employer side after browser deletion. Local deletion cannot recall an application or remove an employer record.

The optional Outlook worker limits selection and message size, reduces chosen messages to plain text and clears the raw byte buffers. Garbage collection and browser storage provide no secure erasure guarantee. Saved message text, sender and subject can contain private information. Keep only selected items, use a private browser profile and revoke provider access independently. Aggregate health checks stay with the employer. No analytics, remote monitoring or new live connection was activated.

## 0.6.37 · Local development

**Per-job approval.** A paired owner who approves sending shares the chosen application with the private Cloudflare service and the selected employer. An approved public intake would receive the reviewed application directly on its own origin. A Lever employer would forward the resume, letter text and selected contact details under its own agreement. No public grant is active.

**Messages.** Folder access is read-only, user-initiated and held in memory while Inbox is open. A browser can remember permission independently. Scanning reads file contents before selection, so choose a dedicated folder. Save only needed messages. Local storage is accessible to others using this browser profile. Downloaded backups can include private text. Clearing local data cannot remove original messages, exports, employer data or Microsoft permissions.

Outlook is off by default. If configured, the applicant explicitly permits an on-demand read. Microsoft grants broader mailbox access than the ten-message selection. The dedicated worker checks the expected account before reading messages. It may receive unrelated content and attachment bytes. It requests no mail write, send or offline permission. The app stores no access or refresh token. See [Outlook scope and revocation](MAIL_PROVIDER.md).

## Local 0.6.36 changes

**Imported messages.** Import only messages you choose to keep on this device. A preview stays in memory until saved. The Inbox stores plain text, sender, subject, date, a content identifier, read state, category and optional Tracker ID in ordinary browser storage. Attachments are ignored, active markup is discarded and common links and verification codes are masked. Masking cannot catch every secret. Review the content before saving. The browser profile and exported files can expose these messages. Site data export includes the Inbox. Application backup does not. Delete messages separately or clear all site data. No automatic mailbox access, reply, read receipt, network fetch of mail assets or employer confirmation comes from this import.

**Individual employer intake.** There are no enabled employers. A future approved integration would perform two public job checks on the specified employer's HTTPS endpoint, exposing ordinary connection metadata. The employer only receives the selected DOCX documents, reviewed fields, permission reference and an attempt identifier when the applicant chooses Send application. The site keeps a local record. Employer retention and deletion policies apply to the copy they receive. Removing browser data cannot recall a submission.

## Reviewed applications in 0.6.33

Public Apply prepares documents locally. It requires no GitHub identity. Opening a form exposes ordinary connection information to that site. Filling a field or attaching a document can share it immediately. Check the employer and content first. The extension asks before filling. One-time toolbar answers are kept out of the reusable profile.

The owner's optional cloud service is a separate trust boundary. Fast Apply sends the approved original, profile and answers. **Approve and send** sends the chosen resume, optional letter and explicitly selected additional answers through Cloudflare to the chosen employer. A missing fact may require a further answer before submission. Closing the page does not cancel an accepted cloud task. The private Worker retains the existing application status and duplicate history. With **Show me the completed form before it is submitted** on, the employer's form receives the files and answers while it is filled, before your final approval. The private service then keeps the files, profile and shown answers for up to 24 hours, until you approve or cancel. It also keeps them for up to 24 hours while the form waits for a missing answer. Answering starts a new wait. **Remember these answers for other jobs** saves general answers on this device only, and they are sent with later applications. It discards the attempt's documents at the first outcome. A stopped review can keep a document fingerprint for comparison until resolved, removed or aged out.

Auto-apply is off until the owner starts it. With **Ask me first**, it fills matching forms with the approved resume and answers and keeps them for up to 24 hours until you approve or cancel. Turning it off deletes the stored resume and the forms that still wait. If the saved resume came from Profile, its text is stored with it to compare it with job descriptions, and is deleted with it. So are the match scores and the record of recent checks. Company names from your Tracker at an assessment, interview or offer stage are sent so that Auto-apply can leave them out.

**Phone alerts** are optional. The browser's push service (Google, Apple, Mozilla or Microsoft) gives this device an address, which the private service stores until you turn alerts off or disconnect the device. An alert has no content. The push service can see when one is sent.

A reviewed request also leaves a temporary copy of its files and job answers in that tab for follow-up questions. Reuse expires after one hour and requires the same approved setup. The copy is pruned on expiry checks and final status refresh, and cleared by clearing site data. Browser session restore may retain tab storage. Use a private device and avoid sharing browser profiles. Use the same tab to answer questions, unless the form is held by the private service as described above. If the reviewed files are gone, check the current status before starting over.

## Direct postings and review history

An attribution link can lead to a board. Only the applicant’s deliberate choice of a direct posting opens an employer handoff. Adding a reviewed public description to a queue keeps text in tab storage until removal, tab closure or expiry of access within 24 hours. Clearing AspirantsForYou website data deletes that tab’s capture. Do not paste private notes into a description. A public source URL or requisition can identify the job you chose.

Choosing **Fill selected fields** discloses the selected data to the employer immediately. An employer can process an upload before final submission. AspirantsForYou reads no mailbox, passwords or verification codes. The extension keeps review state locally. On the paired Tracker tab, **Send update to Tracker** transfers a job-bound status and time after your approval. It omits form responses, field contents and credentials. Clear website and extension data separately.

Your personal career data stays on your device until you choose to share it with an employer.

AspirantsForYou has no account system, analytics tracker, cloud sync, remote model inference or career-data API. Public feed requests have static paths. The static host receives routine connection information such as IP address, user agent, requested URL and timestamps. Opening a public posting or application takes you to a third party that receives ordinary connection details and may have its own account or cookie policies.

## Optional public description lookup

Choosing **Load from Greenhouse** or **Load from Greenhouse & prepare** makes one direct GET for the selected public job. Greenhouse receives the employer board token, posting ID, site origin, IP address and browser details. The request includes no cookies, credentials, referring page URL, search terms, resume content, preferences or answers. The description is processed in memory. A user can separately choose to save application materials or records. There are no automatic background lookups for these jobs. Pasting the description remains available without requesting it from Greenhouse.

The optional **Include public application questions** checkbox adds only a fixed questions flag to the selected job lookup. Matching and corrections happen on your device. The lookup does not send responses. Preliminary drafts and the two generated DOCX files stay in memory until you download, save or share them.

**Employer forms on the website** require separate, reviewed employer permission. The shipping list is empty. For an eligible review, **Fill employer form** opens the named employer’s dedicated page inside AspirantsForYou and transfers your selected contact details and both reviewed documents to that origin. The employer can see them at fill time, before you click Submit. Normal browser network metadata and cookie policies apply to the employer page. Closing it cannot recall data already shared. No AspirantsForYou service receives a copy. An employer’s access to fields filled using the desktop extension also starts before submission.

## Resumes and drafts

Jobs holds an uploaded or pasted resume in this tab's memory for use across applications. Reloading discards unsaved input. **Save as default** stores the extracted text, name and a version identifier in this browser profile. **Set as default** chooses a version already saved. Jobs can select your default or the only saved resume on a later visit. **Clear selection** changes the current page only. Remove saved versions in Profile or Apply, or clear website data to delete them. Website profiles share this browser's storage. Switching profiles changes the active answer bank and resumes while existing Tracker records stay available.

AspirantsForYou can suggest contact details from the resume. Saved answers take priority. Review suggestions before choosing **Include reviewed answers**, which starts off. Work authorization and sponsorship answers in the private bank remain manual. Your document text may itself contain contact or eligibility information. Check both drafts before sharing.

The application review can store the role, source link, resume name, version fingerprint, score, tailored resume, letter and included answers in website Tracker. Continuing to an application saves the review before opening the destination, so a saved review does not prove the employer received it. **Save reviewed pack** saves a copy when there is no posting link. The review queue separately stores preferences, a reference to the selected saved resume and queue identifiers. Clearing the queue leaves Tracker records and saved versions in place.

The optional example selector runs only on request with Chrome’s installed local model. It receives up to eight candidate examples and a short posting excerpt. AspirantsForYou accepts only two valid indexes into the examples and uses the original resume text. There is no network fallback. See [local AI](LOCAL_AI_STRATEGY.md).

## Optional desktop extension

The paired version 0.6.6 ZIP registers a local script on the configured AspirantsForYou home, Jobs, Apply and Autopilot pages and a browser service worker that handles requests. It has no standing access to employer websites. The script announces that the extension is available. The website cannot request your extension profile, saved originals or browsing history through this connection.

1. **Get job from** the displayed portal opens a supported public listing. The extension session holds one pending request with the public job details, request ID, tab and document identifiers and an expiry of up to ten minutes. On the permitted posting, choosing **Read job & return to AspirantsForYou** returns the visible job text and matching details to the original sheet. This step reads no resume or form fields. The website uses the selected resume locally. Cancel the request in the sheet or let it expire.
2. **Continue with AspirantsForYou** transfers the approved documents, review identifiers, public posting link and any answers you included to the extension on this device. It replaces the previous session drafts and opens a supported employer form. Choose **Manual** to skip this transfer.
3. The toolbar asks you to authorize the employer and review the fields and attachments. A profile saved separately in the extension may supply suggestions. The employer's page can read fields and upload documents immediately after you choose to fill them, before you submit. An original file you select may contain metadata. The extension keeps a local review record that can include the selected documents, answers and eventual outcome. The employer path excludes query strings and fragments. A retained listing link is stored separately for Tracker matching.

**Test autofill** opens an extension-only example. It contains no live application, saved answers or submit action. In **Preview** you can omit individual answer values. Review your documents for personal information independently. Browser downloads remain on disk after clearing site data.

Using **Share with extension** or **Export for extension** saves the reviewed packet in Tracker and reserves a handoff. Desktop pairing and manual transfer both require review. PDF and DOCX downloads alone do not create a Tracker record.

The alternative **Share with extension** action puts a hidden read-only packet in the approved website tab for up to one minute. It requires an exact site, active tab, unexpired unchanged packet and separate popup confirmation. The posting link is optional for this route and file imports. Hidden content remains readable to software with access to this page. Use a trusted browser profile and review other extensions' permissions.

Standalone posting import also requires a one-time choice. A public link without query or fragment can be kept for return and matching. Only a deliberate receipt return can update a previously reviewed website record from the paired extension. No application data is sent to a AspirantsForYou service.

## Optional reminders

**Settings → Enable desktop reminders** turns on Tracker counts while AspirantsForYou is visible. The site stores the last counts locally to reduce repeated alerts. Optional background checks only recheck public feed files while the queue page is open. A Greenhouse public lookup requires a separate action. The Autopilot schedule has its own optional count summary. Both need browser notification permission. The extension separately requests Chrome permission when you choose **Enable local desktop notifications**. Its alerts show counts for verification, manual review and confirmations. Counts can be visible on a shared or locked screen.

A verification reminder can retain the employer origin, a digest of the application path, the job and company, timing and the type of interruption in extension storage. The original tab reference lasts only for the browser session. Complete authentication directly with the employer. Never enter your password or verification code into AspirantsForYou.

## Clearing data

Website and extension storage are separate and readable by people with access to the same browser profile. Use **Privacy & data** in the website footer to clear site storage. Site reset signals other open tabs and clears AspirantsForYou session entries. Check discarded tabs separately. **Clear application** removes the extension's current drafts and link. **Clear all extension data** also removes saved contacts, original resumes, permissions recorded in settings, queue records and duplicate protection. Clearing either store cannot withdraw employer copies.

Keep downloaded PDF, DOCX and JSON files and readable backups private. Delete those copies separately. Clipboard history, browser password managers and notifications are controlled by the browser or device. The website's profile and Tracker backup files have separate restore controls.

## Automatic submission and privacy

Version 0.6.6 ships with no approved employer connections. On an approved deployment, you could open a review in the paired desktop extension or import reviewed files. The paired transfer uses an in-memory, single-use offer to one extension tab and requires no download. Selecting and confirming a batch is a separate action. The check discloses only the job path and ordinary connection details to that employer. An eligible application sends name, email, optional phone, resume and letter as DOCX files, an employer approval reference and a random attempt ID to its dedicated intake. The documents contain whatever the applicant included. No contact list, complete profile, credentials or unrelated answers travel with them.

The extension stores attempted documents, status and any verified employer reference locally. The applicant can return outcomes to Tracker. Closing the batch stops new sends. Clearing local storage cannot retract an upload or delete exported files. Delete downloaded JSON separately. Avoid shared browser profiles and synced download folders.

## Private one-tap Apply

**Employer questions.** Answers to an employer's own questions stay in this browser with the Apply setup. They are sent to the private service with an application to that employer. While Auto-apply is on, the service keeps them with the resume and other answers. Turning it off deletes them.

**Find hiring manager.** Opening this window for a Greenhouse or Ashby job makes one direct GET to that employer's public job board to read who the role reports to. The provider receives the employer board, the posting ID for Greenhouse, the site origin, IP address and browser details. The request includes no cookies, referring page URL, resume, name or message. The result stays in the window until you save it to Tracker.

**Fill this form.** On a listed application site, the extension reads the field names of the open form after you choose **Read this form**. Values come from your saved extension profile, resume or reviewed application and go into the page only after you choose **Fill selected**. The employer's site can read them as soon as they are filled. AspirantsForYou receives nothing.

**Copy my profile.** When you choose it in the extension on this site, the extension reads your active profile, saved answers and approved resume file from this browser and keeps its own copy after you choose **Save in extension**. Work permit notes and legal or identity answers are not copied. **Delete profile** in the extension removes the copied details and answers. Remove the resume file there separately.

**Forms you filled.** The extension keeps the address, page title and date of up to 200 forms, and whether you marked them as submitted. They stay in the extension until you clear its data. Tracker receives one only when you choose it, and saves it only after you check it.

**Reply alerts.** The optional Gmail script runs in the applicant's own Google account with read-only mail access and permission to email that same person. It is not connected to this site unless the owner chooses to show replies there. In that case the private service receives a one-way message reference, the company name, a type and a time for each reply, up to 100. It never receives the sender's address, the subject or the message. **Disconnect from this site** deletes them and ends the script's key. Hiring manager searches open LinkedIn or Google with the company and role in the address. A receipt or a waiting code is reported as its type only. The code itself stays in Gmail.

The site owner can pair their own devices with a private Cloudflare service. When the owner taps **1-tap Apply**, the resume and saved answers for that job pass through it to the employer's form and are deleted after the attempt. The service keeps the job link, title, status and any unanswered question text for up to 30 days, and a job key to prevent duplicates. Public job search and document preparation require no connection to the private service. On paired devices, opening Jobs, refreshing it or visiting the 1-tap list checks followed companies through the private service. Board requests contain the provider and board name. Search words, filters and documents are excluded. Paired status checks can also sync dated Tracker entries to the private application history for duplicate prevention. Unpaired visitors use public feed files only.

If setup is incomplete, a reference to the selected posting is kept in the current tab for up to 30 minutes. Dismissing the selection clears the reference. Saving setup cannot send an application.

The owner can approve a single Profile upload for direct applications. Until approved, the original file remains temporary. The browser saves the approved file separately from searchable text. Profile backup excludes private device access, the original file and direct submission approval. Switching to a different profile disables a Profile-bound approval. Older standalone approvals have their own settings.

Where enabled, the owner can explicitly choose **Verify with GitHub** in Profile instead of a private invitation. GitHub sees the sign-in and returns public account details to the Worker, which checks the configured account ID and discards the token and provider response. It requests no private email or repository permissions. The flow uses a short-lived secure browser cookie, a same-tab expiry and one-use server records. Ordinary public browsing does not start verification. See [Owner sign-in](OWNER_SIGN_IN.md) for expiry and revocation limits.

The owner can also turn on auto-apply. While it is on, that private service stores the resume, contact details and saved answers so that it can apply when no device is open. Turning it off deletes them and any waiting application. It keeps job keys to avoid applying twice.

The service also keeps the owner's list of earlier applications until the owner removes them. Each entry holds the company, job title, job key, date and the tool that sent it. The owner can import such a list from a file and clear it on the 1-tap page. Connected devices keep a copy. No other visitor can read it. When the owner taps the check for earlier employers, the service reads each employer's public job list by board name only.

From 0.6.26 the website no longer sends jobs to the laptop queue. For jobs already in it, this applies. Lever and Workday jobs wait in the same private service for the owner's laptop, with the resume and answers for that job, for up to 14 days. Once the owner connects the laptop in the extension's settings, the extension asks the service for waiting jobs once a minute and receives one job at a time. The service deletes the resume and answers when the laptop reports a result. For an open Workday job the extension keeps them in memory until that tab closes or Chrome quits. The extension sends back only the job's status and the text of unanswered questions. It is off for everyone else and then makes no requests.
