# AspirantsForYou · Sandbox validation checklist

**Blocked pending separate approval for each pilot.** Local v0.6.42 has zero enabled public employers and Outlook is off. Auto Apply is an isolated offline simulation. Neither pilot would authorize a scheduled send.

Before either pilot, record the owner, administrator, approved HTTPS origin, test window, expiry, stop contact, deletion date and artifact digest. Use a fresh browser profile and synthetic fixtures only. Rerun the offline browser tests. Require a separate sandbox build review. Keep the public release gates closed. Record only redacted outcomes and counts.

## Employer pilot · one Lever test job

- [ ] Obtain employer and provider permission for an isolated non-hiring tenant. Confirm publication, commercial snapshot and attribution terms, submission rights, independent receipt access, quotas and retention. Disable applicant notifications, mail, exports and downstream tasks.
- [ ] Confirm title, site slug, lowercase posting UUID and region. Test data must support anonymous GET on `https://api.lever.co/v0/postings/{site}/{postingId}?mode=json` or its `api.eu.lever.co` equivalent, returning matching hosted and apply URLs. Stop if the posting is hidden, the endpoint differs or testing risks public recruitment.
- [ ] Employer engineering owns the Postings API access, dedicated HTTPS host, Node 24 adapter, private durable ledger, identity key, backup and pause switch. Require independent candidate authorization without browser credentials, scanning, form checks, cross-channel duplicate checks and shared quotas. Email and Origin alone prove nothing.
- [ ] Align time-limited publication, intake and web-send approvals. Review extension scope, exact website origin and [host contract](LEVER_INTAKE.md). Pin `/jobs/careerkit.json`, `/jobs/{job}`, `/jobs/{job}/careerkit/single` and its `/receipt` subpath.

| Test | Pass criteria |
| --- | --- |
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
| M0 · Block the popup, delay a read or suspend the tab | Require fresh consent after a blocked popup. Simulate a 90-second overrun in the worker or before showing its results. No additional message request or partial import. |
| M1 · Deny, mismatch accounts, cancel, expire or throttle | No exchange on denial or mail read on mismatch. In stubs, return a valid body followed by 401, 403 or 429. Require no preview, partial save or automatic retry. Clear address and consent. Never deliberately exhaust provider quotas. |
| M2 · Select folder, interval and one body | Headers first. Only **Read selected** fetches that body. Reject mismatched MIME. Review category and job link before saving. |
| M3 · Reimport, follow link and revoke | One message, correct job, unchanged read flag and Tracker status. Applied mail cannot verify a send. Unauthorized reads fail. |

**Rollback** by cancelling the worker, closing test tabs, revoking test grants through the administrator, removing local test messages and restoring the disabled build. Verify the callback, Outlook button and Microsoft network allowances are absent. Check local .eml import. Local deletion alone cannot revoke consent.

Each administrator signs off on evidence and cleanup. A failed case blocks that integration. Production requires separate approval.
