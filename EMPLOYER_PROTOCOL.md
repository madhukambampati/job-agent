# Employer application protocols

**Current availability** — The release registry is empty. No real employer has authorized or validated this protocol. Existing Greenhouse, Lever, Ashby and other portal support remains supervised. AspirantsForYou does not operate a submission server.

This interface is for employers that explicitly accept application packages through a dedicated, employer-controlled HTTPS intake. It needs no private API key, employer account, browser cookies or applicant password. An employer that requires any of those, an individual declaration, a signature, a login, a code, screening questions or a human challenge must keep the application on its manual workflow.

## Single application from the website · v2, local prototype

The [Lever employer adapter](LEVER_INTAKE.md) implements this interface on the employer side. Its private provider key must never enter the applicant client, the feed or the owner Worker. No employer or public posting has been activated.

This is a proposed interface for a willing employer. Existing ATS domains do not implement it. **No public destination is enabled.** Follow the onboarding and revocation requirements below. The job publisher, extension intake and [website submission grant](web/lib/single-grants.mjs) require independent permission. The website grant has its own public approval reference for the same dedicated HTTPS origin and company, and expires no later than the underlying intake. A test build must never be published. The production policy remains same-origin while there are no grants.

Use the exact path `/jobs/{published-job-id}/careerkit/single` on that employer's dedicated HTTPS origin. The employer must authorize the website origin for CORS, reject unintended origins and validate permission, volume, duplicates, job availability and allowed fields at submission. Never rely on CORS or a public approval reference as a credential. An employer requiring authentication must stop the public flow. No redirects, cookies, referrer, arbitrary callback URLs or executable response content are accepted.

1. After local review, **Check employer requirements** requests the public job over GET. Return HTTP 200 and a flat JSON object containing only `version` (2), `job`, `company`, `title`, `approval`, `step` and `fields`. For `step: ready`, also require `processing` with one recognized value from the table below. Stop responses omit it. A ready employer with approval for receipt lookup can add exactly `receiptCheck: true`. All metadata and capabilities must match across both checks. A ready response starts the ordered field array with `name` and `email`. Optional requests can include `tel`, `city`, `portfolio`, `notice`, `salary` and `start`. Each requested value is required. The website supplies its own questions and accepts no employer instructions. A step of login, register, verification, declaration, questions or closed stops the transfer. Unknown responses also stop it.
2. The applicant reviews the destination and all requested answers. A trusted **Send application** click consumes one in-memory authorization within ten minutes. The website rechecks the requirements and current profile. A changed review, an origin without Web Locks, an ambiguous duplicate or an unavailable Tracker blocks sending. No background task, mailbox message, pasted job, review queue item or extension call can authorize this path.
3. Before dispatch record an unverified attempt locally. Send one multipart POST with the random `attempt` UUID, `approval`, the exact reviewed `processing` value, the requested fields, `resume` and `letter`. When both checks requested receipt lookup, include one independent random UUIDv4 as `proof` for the employer. Never forward the proof to the ATS. Each DOCX is limited to 1,000,000 bytes. The employer must enforce idempotency for the attempt and independently prevent repeated submissions by the same person for the same job across devices, lost responses and deleted records. Require a way to check an uncertain attempt with the employer.
4. Only a matching HTTP 201 response containing exactly `version` (2), `job`, `attempt` and an employer-issued `receipt` can confirm success. The reference must be distinct from the attempt ID and pass the bounded reference validator. All responses must be UTF-8 application/json up to 4096 bytes. Requests time out after 15 seconds. After dispatch, interruption or any ambiguous reply retains **Submission unverified** and the attempt ID. Never retry on timeout. If Tracker changed during a successful send, preserve that edit and show the returned receipt for the applicant to retain.

### Processing disclosure from 0.6.43

The two requirements checks must agree. The website renders its own text. No remote instructions, markup, destination or additional permission are accepted. The server must reject a missing, changed or repeated processing value before scanning or forwarding files. This identifier is public contract metadata and cannot establish independent applicant or employer authorization.

| Value for a ready offer | Supported handling |
| --- | --- |
| `employer-docx-v1` | Direct employer intake of both DOCX files. A host using the Lever conversion cannot advertise this mode. |
| `lever-comments-v1` | Employer forwards contact details and the resume DOCX to Lever. It converts the reviewed letter to plain comments. Fields in order are name, email and optionally tel. |

Coordinate both sides before any authorized pilot. Older ready responses lacking this field cannot initiate a send in the new client. The new Lever adapter rejects stale multipart requests missing the field. Existing receipt checks have no such field and remain read-only.

### Optional read-only reconciliation

After an uncertain send, only an explicit **Check receipt** action in the original tab may send a JSON POST to the same `/single` path with `/receipt` appended. This endpoint cannot accept an application. Require exact `version`, `job`, `approval`, `attempt` and `proof` values, an independent employer authorization check and the application's approved website origin. No files, email, job text or candidate fields travel in the lookup. Allow the Content-Type preflight only for POST. Require the same receipt schema as the original send, with HTTP 200 for a successful lookup of a durable acceptance. Any missing, changed or mismatched evidence leaves the attempt unverified. Limit proof validity to 24 hours or earlier grant expiry. See [Lever handling](LEVER_INTAKE.md). The employer must suppress request logging and prevent proof disclosure.

### Separate extension intake · v1

## Onboard an employer

1. Obtain written authorization covering this intake, supported jobs, application automation, permitted applicant data, volume, retention, expiry, incident response and revocation. Separately verify domain ownership, applicable platform terms and a designated employer contact. Public access to job listings does not establish submission permission.
2. Obtain an authorized non-production endpoint and verify the contract with synthetic materials. Test closure, withdrawal of permission, a human check, conflicting fields, duplicate attempts, unavailable service, redirects, rate limits, missing receipts and interrupted connections. Check the employer's records and verify idempotency. Never send a real application for testing.
3. After approval and review, include the dedicated origin in [the release registry](extension/partners.mjs). Use the exact company label, a public permission reference and an expiry in canonical UTC. Keep contracts, secrets and applicant data out of the registry. A second tenant requires a distinct origin and reference. Neither imports, job text, a toolbar origin permission nor website messages may change the registry.
4. Validate the production package and expected extension origins. The packaging script generates a narrow extension connection policy, rejects fixture configuration and excludes the paired website. Chrome receives no general employer host access. The employer must permit the actual extension origin through CORS. Unpacked extension IDs can vary per installation. Do not enable a destination unless the employer can support the authorized origins safely.
5. On revocation, the employer must disable both methods immediately, including for older installations. Remove the permission from future releases. Existing copies still enforce expiry and check current availability before each transfer.

The following entry is a reserved test fixture. Production rejects it.

```json
{
  "origin": "https://hiring.example.test",
  "company": "Synthetic Employer",
  "approval": "TEST-01",
  "expires": "2099-01-01T00:00:00.000Z"
}
```

The public posting must exactly match `{origin}/jobs/{job}`. Identifiers have 1–100 ASCII letters, digits, underscores or hyphens and start with a letter or digit. URLs containing credentials, extra paths, query strings, fragments, encoded aliases or a trailing slash are ineligible. Any change of company, title or requisition requires a fresh check. Never recycle a requisition identifier.

## Optional publication feed for an approved employer

The website queue can now discover a full posting on a dedicated employer origin. **Two approvals are independent.** A publication grant allows public display. Delivery additionally requires a current intake grant for the exact company and origin and the separate applicant authorization below. An employer may publish jobs without accepting any automatic delivery. An applicant can still manually enter a posting for a currently approved intake without adding it to the catalog.

1. Verify the rights in [the source registry](JOB_SOURCES.md) and the public, credential-free HTTPS origin. Add the reviewed publication configuration to [partner boards](scripts/partner-boards.mjs). Use platform `careerkit`, a stable board ID, company, origin, public rights link, review day, canonical UTC expiry and the verified request interval. Enable commercial reuse and snapshots only if granted.
2. The employer serves a complete version 1 snapshot at `GET {origin}/jobs/careerkit.json`. It has at most 250 rows. The response below uses a reserved example for controlled testing.

```json
{
  "version": 1,
  "company": "Synthetic Employer",
  "complete": true,
  "jobs": [{
    "id": "QA-01",
    "title": "Quality Engineer",
    "description": "Build browser tests. Experience with Playwright is required.",
    "location": "Toronto, Canada",
    "active": true,
    "workplace": "hybrid",
    "employmentType": "full-time"
  }]
}
```

3. Include `id`, `title`, `description`, `location` and `active` for each row. Optional fields are `posted`, `expiresAt` (ISO timestamps with explicit time zone), `workplace` and `employmentType`. Omit unknown values. The validator rejects unrecognized fields, repeated IDs, partial snapshots and supplied URLs. A complete empty snapshot retires this board's listings. The link is always `{origin}/jobs/{id}`. Keep the normalized description within 12,000 characters for automatic review. Excerpts cannot qualify for delivery through discovery.
4. The release build must pair the current site and extension. The scan compares publication metadata on the public index and detailed listing. The extension checks intake permission independently. Publication expiry prevents new imports and excludes affected listings on the next valid build. Disable intake immediately if authorization is withdrawn. Verify purge of previously served copies separately, including CDN caches and old deployments. A build failure cannot remove an earlier deployment.
5. A paired applicant can choose **Open review in extension**. The matching Tracker reservation precedes an in-memory handoff to one newly created extension tab. The receiving page validates the packet again. There is no URL payload, retained transfer file or preselected authorization. Closing the tab, worker interruption or expiry cannot start a submission. The applicant can instead use reviewed JSON files for a batch. Restoring a lost copy from Tracker requires the original, unchanged review and a current matching intake approval. Recovery does not start a request, change the application ID, reset quotas or imply the previous attempt failed. The employer must enforce duplicate protection even after a local reset.

Before onboarding, change the tests that deliberately assert an empty registry to pin the independently reviewed configuration. Keep shipping tests separate from the isolated synthetic build, including the exact network allowlist. Never enable fixture mode in a distributed extension.

## Check availability

After the user authorizes a batch, the extension requests `GET {origin}/jobs/{job}/careerkit`. This sends no candidate profile, answers, resume, application text or attempt identifier. The employer can see the public job ID and ordinary network metadata, including IP address and browser origin.

Return HTTP 200 and a UTF-8 JSON object with exactly the following fields. Values must match the approved employer and posting. The field array is ordered. Telephone is supported but optional. A closed listing, expired approval, additional field or any human step prevents delivery.

```json
{
  "version": 1,
  "job": "QA-01",
  "title": "Quality Engineer",
  "company": "Synthetic Employer",
  "approval": "TEST-01",
  "active": true,
  "screening": false,
  "verification": false,
  "fields": ["name", "email", "tel", "resume", "letter"]
}
```

The extension keeps the successful check in memory for one attempt on this exact application for at most 60 seconds, bounded by the approval expiration. It does not persist this authorization across a reload. The employer must independently recheck eligibility and expiry when accepting the submission.

## Accept one application

The extension records an unverified local attempt and rechecks the queue controls before `POST {origin}/jobs/{job}/careerkit`. The multipart form contains only these fields.

| Field | Contract |
| --- | --- |
| `attempt` | Random UUID v4 generated for this attempt. Use it as a unique idempotency key. |
| `approval` | Public employer permission reference from the registry. |
| `name`, `email` | Reviewed full name and email. A reviewed first and last name can supply the full name. |
| `tel` | Reviewed phone number when supplied. Otherwise omitted. |
| `resume`, `letter` | Locally generated `Resume.docx` and `Cover-Letter.docx`, at most 1,000,000 bytes each. |

The applicant must check both documents for anything they do not want to disclose. A DOCX can include additional personal details in its text. No other saved profile fields, screening answers, search history or Tracker IDs are separate fields in this transfer.

The employer must independently authorize requests, validate inputs, enforce limits and prevent duplicate creation atomically, including repeated attempts from a different device. Check the exact permitted extension origin. **CORS controls response access and cannot prove applicant consent or prevent all cross-origin requests.** Neither an approval reference nor an attempt ID is a secret. If the employer requires authenticated submission, use its manual process. Never put employer or applicant credentials in the extension.

Return HTTP 201 only after accepting the application durably. Echo the exact attempt ID and job with a distinct, unique confirmation reference. The receipt must contain 1–96 ASCII letters, digits, periods, underscores, colons or hyphens, starting with a letter or digit. It must not contain personal information.

```json
{
  "version": 1,
  "job": "QA-01",
  "attempt": "186ae00d-95e3-42ac-9357-c76de7ca67ff",
  "receipt": "TEST-RECEIVED-001"
}
```

## Failure and privacy rules

- Both methods use HTTPS with credentials omitted, no referrer, no caching, no redirects and a 15-second timeout per request. The employer should return `Cache-Control: no-store` and `Content-Type: application/json`. Only responses of at most 4,096 decoded bytes are read. No responses can supply executable instructions, callbacks or new destinations.
- The extension never retries a submission. If a request might have reached the employer, the record remains **Submission unverified** unless a valid matching receipt is saved. Check the employer’s records before any further action. Closing a tab cannot recall a sent request.
- HTTP failures and uncertain delivery halt that origin for the batch. An HTTP 429 also triggers a local cooldown. The employer enforces its own limits regardless of client state. Do not enable an integration with stricter rate limits than the client can honor.
- Eligibility checks and application materials go directly to the approved employer. No AspirantsForYou backend receives or forwards them.

## Reproduce the isolated tests

Run `node --test --test-isolation=none scripts/employer.test.mjs scripts/partner-export.test.mjs scripts/partner-boards.test.mjs scripts/retire-board.test.mjs` for the contract and website export checks. These tests use synthetic inputs and stub the HTTP transport. The Chromium integration suite in [scripts/dispatch-smoke.mjs](scripts/dispatch-smoke.mjs) intercepts a reserved test destination. Neither test establishes live employer support.
