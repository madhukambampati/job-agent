# Architecture

1. Public sources → bounded Node collection → normalization, deduplication and classification → immutable JSON pages and compact on-demand regional indexes → atomic manifest update → static hosting.
2. Vite/React website with Jobs, Apply and Tracker → same-origin public feeds → client-side query and optional private resume matching. React renders untrusted copy as text. Local and session storage hold deliberately saved data and local handoffs. PDF.js uses a local worker; DOCX extraction accepts only bounded document XML.
3. Chromium Manifest V3 extension → local storage in trusted contexts → approved active tab with exact origin and document binding → visible field review → isolated script that fills approved contact fields, files and letter text. There is no privileged external messaging or background service.

An explicit paired-site transfer reads only approved application text for up to 60 seconds with activeTab and separate popup confirmation. Apply can export a reviewed application file for the extension. Tracker accepts a separately confirmed minimal receipt on the paired route or imports a local outcome file. Reviewed packs retain a random review ID and a SHA-256 of the base resume locally. See [review lifecycle](AUTOPILOT_ARCHITECTURE.md). The two stores are independent. The separate data formats avoid silent transfer. Hosting CSP and other headers are in `public/_headers`. The scheduled job never touches career data.

The default-branch public workflow requests a build through one timestamp file on the CareerKit release branch. The static Workers build restores the latest verified public snapshot and collects eligible sources independently. Public job details are split into pages of 40 records. Browsers revalidate the manifest every 15 minutes while visible, on return, after reconnection and on demand. A newer page and any required regional index load together before the results change. Open applications retain their drafts. The refresh button checks for a published snapshot and never calls a provider or requests a build.

## Direct employer routing

Scheduled builds ingest bounded licensed public datasets separately from job-board feeds. A direct destination requires a validated employer URL, a matching source and a retained source timestamp. Provider, destination, publication time and local display cutoff are separate fields. The client ranks matching direct results first in role searches. The optional `#direct` fragment contains a fixed view name. Typed searches and personal filters stay in memory.

A direct opening can carry metadata only. No description means no draft, score or automatic queue ranking. The applicant can follow the public posting, paste its text on the website, or approve one active-tab import in the desktop extension. A user-approved import and a field review are separate operations. A kept ATS path constrains the form to the same origin, tenant and requisition. Only matched reviews can receive extension receipts in the website Tracker.

## Local Auto Apply

Jobs passes a one-use filter selection to the Apply page through session storage. The main thread fetches the same public regional files used by Jobs. A dedicated browser worker ranks candidates and prepares bounded drafts in memory. Review is local, version-specific and revocable. The user explicitly opens and tracks an attributed posting. There is no remote application queue, MCP connection or background form submission. See [Auto Apply](AUTOPILOT_ARCHITECTURE.md).
