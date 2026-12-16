# Architecture

## Round 5 changes

The version 5 regional indexes include compact public match criteria alongside existing skill tags. The same browser evidence and score caps power ranking and detailed review. No search text, resume or personal ranking goes to the build. A voluntary single-posting lookup is isolated from site requests in a short-lived worker with a dedicated CSP. The website has no server proxy, account or background Greenhouse fetcher. See [Privacy](PRIVACY.md) and [source registry](JOB_SOURCES.md).

1. Public sources → bounded Node collection → normalization, deduplication and classification → immutable JSON pages and compact on-demand regional indexes → atomic manifest update → static hosting.
2. Vite/React website with Jobs, Apply and Tracker → same-origin public feeds → client-side query and optional private resume matching. React renders untrusted copy as text. Local and session storage hold deliberately saved data and local handoffs. PDF.js uses a local worker. DOCX extraction accepts only bounded document XML.
3. Chromium Manifest V3 extension → local storage in trusted contexts → approved active tab with exact origin and document binding → visible field review → isolated script that fills approved contact fields, files and letter text. The paired ZIP adds a content script for home, Jobs and Autopilot and a local, event-driven extension service worker. Neither performs scheduled collection or unattended submissions.

Hosting CSP and other headers are in `public/_headers`. The scheduled job never touches career data.

## Resume selection and application handoff

Jobs holds an uploaded or pasted resume in page memory. A user can save the extracted text as a named version and choose a default in site storage. Jobs selects an existing default or the only saved version. Clearing the selection affects this page. Removing a version in Apply also removes its default reference. A saved website version is independent of any original files saved in the extension.

Version 0.6.3 pairs the packaged extension to one configured site. Its isolated content script runs on the top-level routes at `/`, `/jobs/*` and `/autopilot/` and checks the exact runtime origin. The extension worker validates a user-initiated request and opens a supported public posting or form. No persistent employer host access is granted. The source manifest loaded directly from `extension/` lacks these packaged registrations.

1. For a supported direct listing missing a description, the applicant can request one public posting. The extension session holds one pending request for up to ten minutes, bound to the original tab, its document and the employer tab. A separate toolbar action checks the listing and returns its visible text to the requesting sheet. Matching and drafting use the resume on the website.
2. **Continue with CareerKit** saves the approved pack in website Tracker before attempting a local transfer. On acceptance the extension replaces its session packet, retains the public link and opens the matching form. An interrupted transfer can leave a local review without an employer submission. Field review and final employer submission remain separate user actions.
3. **Share with extension** remains a distinct one-minute transfer using `activeTab` and popup confirmation. A reviewed JSON file also works offline. Tracker accepts a separately confirmed minimal receipt on the paired route or imports a local outcome file. Reviewed website packs retain a random review ID and a SHA-256 of the base resume locally. See [autofill boundaries](AUTOFILL_ARCHITECTURE.md) and [review lifecycle](AUTOPILOT_ARCHITECTURE.md).

The default-branch public workflow requests a build through one timestamp file on the CareerKit release branch. The static Workers build restores the latest verified public snapshot and collects eligible sources independently. Public job details are split into pages of 40 records. Browsers revalidate the manifest every 15 minutes while visible, on return, after reconnection and on demand. A newer page and any required regional index load together before the results change. Open applications retain their drafts. The refresh button checks for a published snapshot and never calls a provider or requests a build.

## Direct employer routing

Scheduled builds ingest bounded licensed public datasets separately from job-board feeds. A direct destination requires a validated employer URL, a matching source and a retained source timestamp. Provider, destination, publication time and local display cutoff are separate fields. The client ranks matching direct results first in role searches. The optional `#direct` fragment contains a fixed view name. Search and filtering run locally. Saving a named search or starting a queue can persist filters on the device.

A direct opening can carry metadata only. No description means no draft, score or automatic queue ranking. The applicant can follow the public posting, paste its text on the website, or approve one active-tab import in the desktop extension. A user-approved import and a field review are separate operations. A kept ATS path constrains the form to the same origin, tenant and requisition. Only matched reviews can receive extension receipts in the website Tracker.

## Local Auto Apply

Jobs can open the queue in the same document to keep a selected resume in memory. Without a selected resume it passes filters once to Apply through session storage. The dedicated Autopilot route can resume a locally stored queue. The main thread fetches the same public regional files used by Jobs. A dedicated browser worker ranks candidates and prepares bounded drafts in memory. Review is local, version-specific and revocable. The user explicitly opens and tracks an attributed posting. There is no remote application queue, MCP connection or background form submission. See [Auto Apply](AUTOPILOT_ARCHITECTURE.md).

## Local reminders

Website Settings controls count-based Tracker reminders while a site tab is visible. Scheduled queue summaries have their own switch. The optional Chrome notification permission belongs to the extension and is requested from its options page. Local verification reminders and the toolbar badge work independently of desktop notification delivery. None of these mechanisms runs unattended employer applications.

## Approved employer intake

The static website and the packaged extension share a validated, source-controlled [employer list](extension/partners.mjs). The list is empty in 0.6.3. A supported public job would require an exact approved company and HTTPS path. The website creates a matching Tracker record before downloading a reviewed file. The extension can import one to ten files into its own page. Only an explicit selection, a checked authorization and a trusted confirmation start delivery. Approval lives for one run of at most ten minutes.

The browser coordinates the batch with a single-run Web Lock. Individual attempts use the same storage lock and counters as assisted reviews. A one-use employer check precedes a durable unverified reservation. The network call occurs outside the storage lock. A matching HTTP 201 receipt promotes only that exact attempt. The extension and website reconcile through an explicit outcome export or a selected paired receipt. No automatic submission loop, tenant credential, scheduler or remote worker is added to CareerKit.
