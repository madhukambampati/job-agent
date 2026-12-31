# AspirantsForYou · Sandbox validation checklist

**Blocked pending separate approval for each pilot.** Local v0.6.43 has zero enabled public employers and Outlook is off. The [Auto Apply demo](AUTO_APPLY_GAPS.md) runs offline. The existing private owner queue is separate. Neither pilot would authorize a scheduled send.

## Decisions before a sandbox

For each pilot separately, obtain written owner and administrator approval for **one named isolated environment, one synthetic test plan and one time window**. Record the approved HTTPS origin, tester, authorization references, allowed operations, limits, expiry, stop contact, retention and deletion date outside the public repository. Do not share credentials, tokens, mail or applicant records in chat or Git.

Rerun the offline browser tests. Require a separate sandbox build review with a recorded artifact digest and a fresh browser profile. The normal release audit deliberately rejects activated integrations. Keep the public build disabled.

## Employer pilot · one Lever test job

- [ ] Obtain employer and provider permission for an isolated non-hiring tenant. Confirm publication, commercial snapshot and attribution terms, submission rights, independent receipt access, quotas and retention. Disable applicant notifications, mail, exports and downstream tasks.
- [ ] Confirm title, site slug, lowercase posting UUID and region. Test data must support anonymous GET on `https://api.lever.co/v0/postings/{site}/{postingId}?mode=json` or its `api.eu.lever.co` equivalent, returning matching hosted and apply URLs. Stop if the posting is hidden, the endpoint differs or testing risks public recruitment.
- [ ] Employer engineering owns the Postings API access, dedicated HTTPS host, Node 24 adapter, private durable ledger, identity key, backup and pause switch. Require independent candidate authorization without browser credentials, scanning, form checks, cross-channel duplicate checks and shared quotas. Email and Origin alone prove nothing.
- [ ] Align time-limited publication, intake and web-send approvals. Review extension scope, exact website origin and [host contract](LEVER_INTAKE.md). Pin `/jobs/careerkit.json`, `/jobs/{job}`, `/jobs/{job}/careerkit/single` and its `/receipt` subpath.

| Test | Pass criteria |
| --- | --- |
| E-pre · Migrate a copy and review the terms | With all earlier writers stopped, migration opens paused. Preserve old receipts, pending duplicate guards and throttle. New receipts need an actual dispatch claim. Before approval the applicant sees Lever named and comments conversion explained. A changed processing mode between checks stops before any application POST. |
| E0 · Revoke rights during the upload, before dispatch or before receipt disclosure | No new provider POST after withdrawal. If one was already dispatched, preserve the reservation and its outcome without disclosing evidence to a revoked caller. A separately authorized read must never replay it. |
| E1 · Cancel, omit a fact, change requirements, require login or exceed a cap | Zero submissions. Request missing facts, stop or hand off. Closed jobs remain closed. |
| E2 · Review both documents and approve once | One reservation and one provider record. Administrator independently matches posting, name, email, optional phone, resume bytes, letter as comments and application ID to Tracker and the ledger. |
| E3 · Drop response after commit in a separate case | Unverified until **Check receipt** in the original tab within 24 hours or earlier expiry. One lookup, no resend. Preserve notes. With storage full, keep the reference visible on phone and desktop. Retry only the lookup. |
| E4 · Missing ID, wrong proof, expiry or revocation during lookup | Revoke in a stub between the ledger read and release. Require 403 without a receipt. No unauthorized disclosure or Applied transition. Block repeats across tabs, restart and other channels. Simulate throttling and pause with stubs. |

**Rollback** on any discrepancy. Pause dispatch, stop ingress, drain in-flight work and revoke test access. Preserve the latest ledger and key. Reconcile pending attempts with the employer without replay. Restore the disabled artifact and verify manual fallback.

## Outlook pilot · one isolated mailbox

- [ ] Entra administrator approves a pre-seeded synthetic mailbox, public SPA compatible with Microsoft’s common v2 authority and exact SPA redirect `https://{approved-host}/mail-provider-return/` including trailing slash. Obtain required tenant consent and applicant approval for each read.
- [ ] Delegated Graph **User.Read** verifies identity. **Mail.Read** covers the entire mailbox. Exclude application, send, write, shared-mail and offline permissions, implicit grants and client secrets.
- [ ] Use public `VITE_CAREERKIT_OUTLOOK_CLIENT_ID` and canonical HTTPS `CAREERKIT_ORIGIN` in the separately approved build process. Verify worker-only Microsoft access and an unframed, no-store callback with no network access. See [mail contract](MAIL_PROVIDER.md).

| Test | Pass criteria |
| --- | --- |
| M-pre · Sign-in timing and scope | Use synthetic responses to test late callback pickup, clock reversal, a delayed response body and an attempt to expand the selection. Expire the callback at 30 seconds and each request at 12 seconds, including suspension. Read only the originally selected messages. Never collect real sign-in artifacts as evidence. |
| M0 · Block the popup, delay a read or suspend the tab | Require fresh consent after a blocked popup. Simulate a 90-second overrun in the worker or before showing its results. No additional message request or partial import. |
| M1 · Deny, mismatch accounts, cancel, expire or throttle | No exchange on denial or mail read on mismatch. In stubs, return a valid body followed by 401, 403 or 429. Require no preview, partial save or automatic retry. Clear address and consent. Never deliberately exhaust provider quotas. |
| M2 · Select folder, interval and one body | Headers first. Only **Read selected** fetches that body. Reject mismatched MIME. Review category and job link before saving. |
| M3 · Reimport, follow link and revoke | One message, correct job, unchanged read flag and Tracker status. Applied mail cannot verify a send. Unauthorized reads fail. |

**Rollback** by cancelling the worker, closing test tabs, revoking test grants through the administrator, removing local test messages and restoring the disabled build. Verify the callback, Outlook button and Microsoft network allowances are absent. Check local .eml import. Local deletion alone cannot revoke consent.

For each case record the case ID, build digest, UTC time, pass/fail/blocked, redacted count of reads or attempts, equality of expected and observed references, and cleanup result. Compare actual references only within the approved environment. Leave a case blocked if independent evidence is unavailable.

Each administrator signs off on evidence and cleanup. A failed case blocks that integration. Production requires separate approval.
