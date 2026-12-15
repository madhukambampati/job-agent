# Local review queue and application assistance

## Website

1. Jobs hands filters to Apply through a one-use session storage entry. The fixed fragment `#auto` selects the mode. No query or resume goes into a link.
2. Start saves filter preferences, a saved resume ID if chosen, waiting, skipped and opened listing IDs, and a concurrency revision in this browser. The resume and prepared text stay in memory. Reopening pauses the queue until the user supplies any unsaved resume again and selects Resume.
3. The page fetches a public country index and up to five public detail pages, each with at most 40 listings. An isolated web worker selects likely matches, checks eligibility, scores detailed descriptions with [requirement checks and score limits](SCORING_METHODOLOGY.md), and prepares evidence-based drafts. Optional local ranking is a separate explicit action in review. It can select examples only. The interface reports partial coverage. A null score is eligible only at a zero threshold. Jobs already in progress or with unverified outcomes are excluded. Similar employers, titles and countries can cause conservative exclusions.
4. The site checks every 15 minutes while visible and active. A failed check pauses review. Pausing, viewing a draft or reaching the queue limit suspends these checks. A resumed pass can change the shortlist. Opening and skipping count against the selected session size. Clearing removes the queue and preserves Tracker.
5. Each opening requires review. Edits revoke approval. The page checks expiry, the last local check time and the current tracker again. A handoff creates or advances only a bookmark to Ready for review. It records no employer submission, sends no files and opens an attributed listing, which can link to a separate employer form. A blocked popup may require opening the link in Tracker. Draft edits are temporary. Download reviewed copies before closing.

## Desktop extension

Transfer a reviewed application from Apply or manually enter an approved employer link in the desktop extension. Importing job files requires confirmation. Only add listing origins to open their pages for manual review. Listing pages cannot receive autofill. Each employer form requires its own permission.

The extension limits waiting jobs to 10 and reviews per session to a configurable 1–10. It blocks repeated base URLs in the queue, persists local outcomes and lets users pause, resume, skip, remove or clear waiting items. Only one job can be in review at a time. A queued resume can be downloaded for manual attachment. Choose a saved resume explicitly in the popup or prepare a job-specific application as described in [Autofill architecture](AUTOFILL_ARCHITECTURE.md). Opening a job never transfers documents or profile details.

Review highlighted fields and file uploads before using the employer's own submit control. Record employer confirmation only after seeing it, or keep the outcome unverified. There is no automated submission, server-side execution, employer confirmation detection or automatic retry. Export outcomes to update eligible website tracker records by exact application URL.

Keep the browser open and device awake during review. Resume from local state after interruption. Unsupported or prohibited workflows remain manual.
