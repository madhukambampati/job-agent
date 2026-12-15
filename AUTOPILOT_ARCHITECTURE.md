# Local application review

## From search to receipt

1. Jobs transfers filters in a one-use session storage entry. The fixed fragment `#auto` selects Review queue. One job accepts a listing or a pasted description. An existing session resume or a single saved version starts drafting immediately.
2. The browser fetches static regional files. It sends no query, score, resume or contact details. A worker ranks the regional index and examines at most five likely pages of 40 jobs per pass. The review screen reports both the candidate count and how many full descriptions were checked. Each batch has 1–10 decisions, including skips. The detailed [match estimate](SCORING_METHODOLOGY.md) defaults to a 70% minimum. Zero also includes unscored postings.
3. The local generator reorders existing examples within their role, uses only supported terms, links changes to original line numbers and prepares an editable letter. Review evidence against a full job description when a feed supplied only an excerpt. Edits, changes of template, optional local reranking or inclusion of answers cancel both approval and a pending transfer.
4. Review the documents. Optionally include the saved contact and screening bank. Work authorization and sponsorship stay manual. The user chooses whether to share the pack with the paired extension, download it, or copy text. The employer can see data immediately upon filling.
5. **Open posting & track** writes the approved pack to local Tracker before opening the attributed posting. A linkless manual job can use **Save reviewed pack**. Closing the form, a blocked popup or an interruption leaves a pending record. Keep the original posting link in the extension for receipt matching when following a board link to an employer.
6. In the [desktop extension](AUTOFILL_ARCHITECTURE.md), verify the exact employer, portal and proposed fields. The applicant submits on the employer site. Reopen the toolbar to check for a matching receipt or record the outcome manually. A missing receipt requires independent verification. Import a receipt into the exact Tracker record using the toolbar or a private JSON file. The stores are independent.

## Limits and recovery

Hourly rechecks start off. Starting a queue always checks once. Automatic checks require a visible, online Apply queue, the user's local time window and at least 60 minutes since the last pass. An overnight window is supported and equal start and end times mean all day. Viewing a draft, pausing, finishing, navigating away or closing the device prevents further scanning. Optional local notifications show counts only after browser permission. There is no email, push subscription or remote worker.

At most three public scan attempts run within one 60-second timeout. Failure pauses the queue. Previously prepared cards remain in memory until recheck or reset. Pause cancels an active pass. Stop returns to setup and clears the saved queue while retaining the visible preferences. Clear queue also resets the filters. Both preserve Tracker and saved resumes. Reopening a saved queue requires an explicit Resume and any unsaved resume must be provided again. A revision ID protects against competing tabs.

An interview scheduled in Tracker pauses the website queue by default. Daily limits default to five and accept 1–50. The website counts tracked openings and application dates for the local day. The extension uses a separate rolling 24-hour attempt ledger, explicit interview pause and a session limit. These limits apply to this browser profile. They cannot enforce a global quota across devices, deleted records or manual actions.

Duplicate checks include normalized URLs, job identities, tracker states, and prior pending, unverified or confirmed attempts. An on-device SHA-256 of the source resume checks consistency against prior reviewed packs for the same company. Differences in whitespace or spelling can also affect these checks. The extension claims a pending record before writing fields. No submission is retried. Failures, authentication, declarations and custom controls require manual review.

## Approval boundary

Review is always on for real destinations. Unattended behavior is exercised only in the separately opted-in local loopback build with reserved, offline test pages. It has no production destination. There are no authorized unattended submission partners, employer account creators or credential stores. Use the employer's own sign-in and your browser password manager. Do not enable automatic submissions by loosening the fixture checks. A live path would need documented portal permissions, exact job and employer binding, verified receipts, interruption and duplicate tests, a local vault design if necessary, and explicit applicant opt-in.
