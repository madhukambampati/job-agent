# Local Autopilot

Transfer a reviewed application from Apply or manually enter an approved employer link in the desktop extension. Importing job files requires confirmation. Only add listing origins to open their pages for manual review. Listing pages cannot receive autofill. Each employer form requires its own permission.

The extension limits waiting jobs to 10 and reviews per session to a configurable 1–10. It blocks repeated base URLs in the queue, persists local outcomes and lets users pause, resume, skip, remove or clear waiting items. Only one job can be in review at a time. A queued resume can be downloaded for manual attachment. Choose a saved resume explicitly in the popup or prepare a job-specific application as described in [Autofill architecture](AUTOFILL_ARCHITECTURE.md). Opening a job never transfers documents or profile details.

Review highlighted fields and file uploads before using the employer's own submit control. Record employer confirmation only after seeing it, or keep the outcome unverified. There is no automated submission, server-side execution, employer confirmation detection or automatic retry. Export outcomes to update eligible website tracker records by exact application URL.

Keep the browser open and device awake during review. Resume from local state after interruption. Unsupported or prohibited workflows remain manual.
