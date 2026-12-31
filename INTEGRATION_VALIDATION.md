# One application and its Inbox · local 0.6.43

**No live employer or Microsoft mailbox has been verified.** Keep public delivery and the Microsoft option off until their respective checks pass. These are independent decisions. Neither needs Auto Apply. Never send an application, an email, a password or a verification code to test a release.

Use the [sandbox checklist](PILOT_CHECKLIST.md) for test cases, required evidence and stop conditions. The [offline operations runbook](RELEASE_OPERATIONS.md) covers baseline comparison, monitoring, staging isolation and rollback. [Gmail](GMAIL_SCOPE.md) is separate. The isolated preview uses a fictional employer contract with questions such as notice period. The real Lever adapter covers name, email and optional phone only.

## What works without a new account

For an independently authorized posting, review both files, check the employer’s requirements and answer any missing supported fields. **Send application** approves only this attempt. On **Submission unverified**, keep the original tab open. Where offered, **Check receipt** works on that screen or in Tracker for up to 24 hours, subject to earlier expiry. It checks stored evidence without sending the documents again. Do not resubmit an unresolved attempt. If the employer receipt is verified but Tracker cannot save it, keep the reference. Tracker stays unverified until a later read-only check succeeds. If lookup is unavailable, use the attempt ID with the employer.

For a question, verification or sign-in that requires a human, download the reviewed documents. **Save documents in Tracker** is optional. It keeps the files locally without the screening answers, reserves a handoff against the limits and enables **Already submitted?** after manual completion. Only report an outcome you observed. A personal report stays distinct from an employer receipt. A closed job has no handoff.

**Review queue** only ranks and drafts. Browser restrictions that prevent the local matching worker from running now stop the check immediately. Open the site in a secure full tab or choose an individual job. Keep the restrictive network policy intact. The old 0.6.38 synthetic harness explicitly blocked all workers. A normal build permits same-origin workers.

Anyone can review application materials locally. An ordinary Lever or Pinpoint link, including the Veeva and Vena examples, leads to a manual application. Preparing documents, opening a form, filling fields or saving a draft does not establish delivery. The applicant can import an original exported message through **Tracker → Inbox → Sync messages**, include it, select its category and job and choose **Save selected**. The Inbox never promotes an application to Applied.

## Repeat the local checks

Use an existing clean development environment with Node 24, the locked dependencies, and Playwright Chromium already installed. Use an unconfigured local build with no client IDs, credentials or owner session. Run these in order in the project directory, without a concurrent build. The employer and provider browser tests intercept reserved test domains in isolated contexts. They do not rely on the interactive 0.6.38 demo.

```sh
npm run typecheck
npm test
npm run build
node scripts/per-job-readiness.mjs
node scripts/dispatch-smoke.mjs
node scripts/partner-export-smoke.mjs
npm run test:simulation
node scripts/autopilot-smoke.mjs
node scripts/mail-provider-smoke.mjs
node scripts/inbox-smoke.mjs
node scripts/inbox-folder-smoke.mjs
node scripts/tracker-smoke.mjs
node scripts/reset-smoke.mjs
node scripts/owner-documents-smoke.mjs
node scripts/cloud-form-smoke.mjs
```

The default-disabled check rejects new grants or a mailbox callback until its policy is explicitly reviewed. The static check compares release approvals and built headers, and checks for the callback files and worker policy. The expected unconfigured result is zero matching employers and Outlook off. Even a configured result cannot establish a contract, present-day job availability, provider consent or delivery. The website test currently **requires the empty release registries**. Keep all sandbox grants and substitute endpoints out of the public build. Review those tests explicitly before any later release allowing a real partner.

## First employer pilot

1. Ask one willing employer's recruiting operations team to designate a Lever administrator, a technical contact and a **non-production tenant or provider-approved test environment**. Obtain written confirmation of the permitted integration, employer-controlled HTTPS domain, publication and commercial snapshot rights, job IDs, expiry, accepted fields and files, authorized website and extension origins, retention, rate limits, revocation and data deletion. Confirm testing can use a private, non-hiring requisition and synthetic candidate with notifications, email, downstream tasks and exports disabled. If Lever or the employer cannot provide this isolation, continue with stubs.
2. The employer must host the reviewed [Lever adapter](LEVER_INTAKE.md) on its own server. The company supplies the region, Lever site slug, exact posting UUID and title and its own authorization for Lever's Postings API. An applicant's sign-in does not grant these rights. Keep all provider secrets, the ledger identity key and the database in the employer's environment. Do not send them to the website owner, the applicant, this chat or the repository.
3. The employer supplies a current form-policy lookup, authorization for each operation, abuse controls, upload scanning, account-wide rate limits and a durable candidate/attempt reservation. Use the [paused pilot wrapper](integrations/lever-pilot.mjs) with one shared private persistent local volume. The employer must control the general request policy, candidate and cross-channel duplicate check, malware scan, final capacity and authorization checks, and receipt policy. A provider key alone is insufficient. Confirm that the separate test job can be verified with the pinned anonymous posting GET without exposing a real vacancy. If the job is hidden from that endpoint, stop at the synthetic tests. An employer that needs a cookie, sign-in or extra question must stay manual under this protocol. Check existing ATS applications from every other intake separately. Do not rely on CORS or an email match alone. Stop if any required field is outside the reviewed contract, if a human check is needed or if the listing changed. The optional receipt endpoint must have independent authorization.
4. Agree the exact job route, published feed, cross-origin policy and grants in [EMPLOYER_PROTOCOL.md](EMPLOYER_PROTOCOL.md). A source record in `scripts/partner-boards.mjs`, an intake permission in `extension/partners.mjs` and a separate web permission in `web/lib/single-grants.mjs` must all agree. The shared registry affects extension permissions too. This requires a separate security review before release. Never turn a public jobs.lever.co link into permission. Rebuild the test bundle in isolation only after explicit authorization.
5. Confirm the host and site implement the same processing notice and have tested the paused ledger upgrade. Only with new permission, use a stand-alone HTTPS tab and synthetic data in that sandbox. From Jobs, choose the exact test job, review both documents, check requirements, correct a missing phone number if requested and approve **Send application** once. Have the employer independently confirm exactly one sandbox application ID, the selected posting, expected answers, resume bytes and converted cover letter text. Compare the ID to Tracker. Retain only redacted evidence. A 200, a network request, a matching email or a success banner alone fails this check.
6. Drop the response after the employer commits acceptance in a second isolated test. Choose **Check receipt** in Apply or use **View in Tracker → Check receipt** in the original tab. Verify that an added note survives. Then separately verify that a changed application, attempt or status prevents reconciliation. The employer must see a lookup and zero additional ATS sends. Verify that a mismatched receipt, a missing ID, expiry, double-click, restart, closure, throttling and a revoked grant cannot create another application. Independently check the provider's own records if no committed ID exists. Never retry to probe the outcome.

## Mailbox pilot

Use the [Microsoft instructions](MAIL_PROVIDER.md) only after approval. A Microsoft Entra administrator should confirm account audience, tenant policy and delegated access for a dedicated **SPA** with an isolated test mailbox. Use the exact approved sandbox origin plus `/mail-provider-return/` with its trailing slash. Use the common Microsoft v2 authority only with a compatible app registration. Allow only delegated **User.Read** and **Mail.Read**. The latter grants broad mailbox access. There is no need for a client secret, sending rights, application permissions or offline access. The approved build requires the public application ID `VITE_CAREERKIT_OUTLOOK_CLIENT_ID` and canonical HTTPS `CAREERKIT_ORIGIN`. Never put a secret in a Vite variable.

Use existing synthetic mailbox fixtures, without sending messages. Confirm the return page and worker headers on the approved sandbox. Verify wrong-account denial, header selection, cancellation, one selected body, preview, category, linked application, duplicate import and preservation of both the mailbox read flag and Tracker status. An email categorized as Applied must leave an unverified submission unchanged. Remove test data and revoke test consent afterward. If the tenant forbids this scope or the browser blocks pop-ups, use exported .eml files.

## Existing owner service

The separate private Greenhouse and Ashby route remains limited to paired owner devices. See [owner verification](OWNER_SIGN_IN.md) for the existing Cloudflare Browser Run and ApplyQueue setup, GitHub OAuth and account checks. The callback uses `/cloud/owner/callback`. The build flag is `VITE_OWNER_SIGN_IN`. The runtime requires `OWNER_ORIGIN`, `OWNER_GITHUB_ID`, `OWNER_GITHUB_CLIENT_ID` and `OWNER_GITHUB_CLIENT_SECRET` for GitHub verification. A pairing variable or created GitHub app by itself cannot establish successful sign-in. No account or live configuration was inspected. Keep these settings private and keep manual completion available for checks that require the applicant.
