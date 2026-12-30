# Security

## 0.6.37 · Authorization boundaries

An authentic user gesture approves one reviewed attempt. The private service still requires an authorized device. Keep the employer registry closed pending the controls in [Employer protocols](EMPLOYER_PROTOCOL.md). [Lever intake](LEVER_INTAKE.md) requires employer-side authorization, archive scanning, rate limiting, durable deduplication and secure key handling. Origin checks alone do not authorize a candidate. Reject spoofed and placeholder receipts. An interrupted send must stay reserved.

Keep provider reads disabled by default. The [Outlook adapter](MAIL_PROVIDER.md) pins the origin, scopes and callback, uses PKCE, rejects a mismatched account and isolates access in a temporary worker. Never log requests containing authorization material or store it with messages. Imported mail and employer descriptions are untrusted text. An email cannot approve, send or mark an application as received.

For the separately permissioned browser form, see [the trust boundary and operating requirements](EMPLOYER_FORM.md). An exact origin, per-attempt MessageChannel, trusted click and reviewed contact-only packet restrict disclosure. A visible form or fill acknowledgement cannot assert submission. No employer frame permissions ship by default.

## Paired employer review · 0.6.6

The top-level paired page can offer one draft after a real activation. The extension checks the origin, permitted route, active document, schema, applicant contact fields and exact employer grant. The worker holds the minimized packet in memory for at most the short offer window. Only the exact extension review page in the newly allocated tab can claim it, once. The offer is bound to the extension's current delivery session. A pause or reset invalidates pending claims. Its authorization box and all candidates start unchecked. A recovered file must match the same role, employer, approval reference, minimal contact profile and original review identifier. It confers no send permission. The website never receives a submission capability. The local ZIP and site have empty publication and intake lists. The [pilot protocol](EMPLOYER_PROTOCOL.md) defines the release gates.

## Direct ATS release checks

Derive the destination from a recognized provider, tenant and vacancy. Reject foreign hosts, redirect parameters, contradictory feed metadata and stale snapshots. Recheck the current posting and selected form at the permission boundary. The public URL, the source link and an approved employer submission endpoint serve separate purposes. No page may supply an arbitrary submission endpoint.

The extension checks each selected field again before filling. A no-write failure can be reviewed and retried up to three times. Changed, interrupted or partial writes require human inspection. Progress updates carry a bounded status and reason. They cannot promote a record to Applied. A receipt must match the reviewed job, URL and application identifier. The extension stores no account passwords or mailbox grants.

The separate Greenhouse reader uses its own response policy bound to the exact Vite asset name at build time. Only this single-use worker can connect to the public board API path. Its one credential-free GET requires a trusted button action, validated source identity, current timestamps and a pinned HTTPS destination. It rejects redirects, oversized responses, identity changes and expired jobs. The worker returns text and any application deadline. The form is locked during the read. Cancellation, unmount or timeout terminates the worker. The extension has no new privileges. Verify both CSP responses after deployment.

- The page CSP restricts scripts, connections and workers to the same origin and blocks framing, form submission on AspirantsForYou, plugins and remote assets. React renders public and imported text without HTML interpretation.
- The job source is pinned, redirects rejected, response size capped and public link scheme/host checked. Unsuccessful refreshes leave the previous manifest readable.
- Document file sizes, PDF pages, retained text and DOCX entries are bounded. DOCX processing reads document XML only and rejects entity declarations. PDF parsing runs with patched dependencies in a worker with WASM and system font loading disabled.
- CSV export neutralizes formula prefixes and escapes quotes. Backup imports rebuild known fields and enforce record/field limits.
- The practice action requires a trusted, visible, user-activated control in a paired top frame. It opens only a bundled extension page. The sandbox reads no saved application, requests no employer data and has no submission endpoint. The practice and handoff message types cannot substitute for one another.
- Sharing or exporting for the extension reserves the same local review as a connected handoff. A locked transfer cannot be edited. Changed evidence, dismissal of the review, a different day or a competing application record prevents reuse. Never rely on browser-local limits to enforce quotas across devices.

- The extension uses restricted local storage, `activeTab` and temporary script execution. The version 0.6.6 paired ZIP registers a content script for the paired home, Jobs, Apply and Autopilot routes and an event-driven extension service worker. There are no persistent employer host permissions, external message handlers, credential collection or unattended employer submissions.
- From 0.6.25 the paired ZIP adds the `alarms` permission, optional access to Lever, Workday and the paired site, and allows extension requests to the paired site only. Nothing uses them until the owner connects the laptop queue. Turning it off removes the employer access and the laptop's key.
- Report vulnerabilities privately using the project owner's nominated security channel when available. Avoid posting private data in public issues.

## Website and extension boundary

- Packaging binds the isolated script to the configured site's home, Jobs, Apply and Autopilot paths. Runtime checks enforce the full origin including the port, the top frame and allowed route. The service worker checks the extension sender, active source tab, document, message shape, request UUID and deadline. Only a trusted click on the appropriate open application sheet control arms a short-lived handoff. DOM events and employer text remain untrusted. The page has no command to read extension storage, select arbitrary scripts, fill fields or submit.
- An employer destination must pass the public posting allowlist. The extension derives the form path from the posting. It rejects arbitrary query parameters, credentials and fragments on the paired path. A pending read stores one request in extension session storage with a ten-minute deadline. The popup requires a separate one-time authorization on the matching employer tab. It checks the exact public link, active URL, top document and request again before returning bounded text to the original document. The receiving sheet checks the request ID, job, title, company when available, text bounds and expiry. Expired and superseded requests cannot authorize another job.
- **Continue with AspirantsForYou** requires reviewed documents. The extension validates the version 2 packet and checks duplicate, pause and review limits before accepting it. A separate toolbar review authorizes disclosure. A retained direct posting constrains the form to its provider origin, tenant and job. The popup rechecks the session packet before scanning, claiming a review and filling. A website transfer never grants permission to scan an employer or submit an application.
- The optional one-minute **Share with extension** path still requires a current packet and popup confirmation. Hidden page content, stored versions, backups and profile-local files are sensitive. Site storage and extension storage have independent erase controls. A default resume is an ID referring to a saved website version. Selecting or saving it grants no employer access. A shared or compromised browser profile can expose local records.

## Verification and notification permissions

A recognized login, CAPTCHA or verification step stops filling. A local reminder can hold the employer origin, a digest of the application path, the job title and company, a review reference, the reason and timing. The original tab ID lives in extension session storage. No challenge text, password or one-time code belongs in a reminder. Rechecking requires a matching form and a new user action. If a fill might have started, inspect the fields manually. Cancelling a pending review after a possible write records uncertainty to preserve duplicate protection.

The extension requests the optional `notifications` permission from its own options page. Its alerts use fixed labels and bounded counts. A page cannot specify notification text or links. Disabling alerts clears the extension preference and requests removal of the optional permission. The website's Tracker reminders and hourly queue summaries use the website's browser permission and separate opt-in controls. A denied notification must never cause a repeat fill or submission.

## Document and receipt boundaries

PDF generation loads local pdf-lib, fontkit and the two bundled Liberation Sans fonts on demand. Font and document bytes stay local. Imported DOCX archive sizes and XML are bounded. Profile bank fields, versioned extension packets and imported tracker packs are validated separately. A website draft cannot enable submission or grant an origin. Event-based receipt import requires the exact paired Tracker, explicit approval, an existing matching review and timestamp checks. No password, extension secret or standing permission is exchanged. An offline test fixture simulation is restricted to the loopback QA pairing and reserved test origins. It must remain absent from real employer workflows.

## Batch delivery isolation

Version 0.6.6 ships with no approved destinations and `connect-src 'none'` on extension pages. Even future releases require explicitly reviewed HTTPS origins, a matching application, an exact preflight, a current applicant grant and a quota reservation. There is no submission message in the site bridge. No page controls selectors or arbitrary endpoints. Attachment generation uses local text. Redirects, cookies, dynamic destinations, unknown fields and ambiguous receipts fail closed. The operator must independently verify employer ownership and permission. The public grant reference is not a credential.

Interrupted attempts remain unverified and block resubmission. Receipt references are bounded text and retained only for observed confirmations. A file backup is user-controlled data and cannot independently authenticate the employer. Guarding retries across different devices or erased extension installations requires employer-side deduplication.
