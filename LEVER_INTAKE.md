# Optional employer-hosted Lever intake

**Local development only.** No live employer, API account, mailbox, or posting is enabled by this module. An ordinary Lever URL continues to use the employer's form. The [adapter](integrations/lever-intake.mjs) runs in a participating employer's own environment. It is outside the website, Chrome extension, feed and owner Worker. It has no listener, database, scheduler or provisioned credentials.

Lever documents its [Postings API](https://github.com/lever/postings-api#apply-to-a-job-posting) for a company's own application form. A public posting does not authorize the use of its application API. Only the employer can confirm the account configuration, approve the data flow, hold its API key and accept responsibility for hosting, deduplication and rate limits.

## What a single job can do

1. A published employer job with matching, unexpired [independent approvals](EMPLOYER_PROTOCOL.md) lets an applicant prepare and review both files locally. The employer must disclose processing by Lever, including the cover letter conversion, before consent.
2. The website asks the employer for requirements. This adapter accepts only name and email, plus phone if requested. The applicant reviews missing facts and approves one application. The browser repeats the check and reserves an unverified Tracker entry before its one multipart POST.
3. The employer rechecks availability and approved fields independently. The adapter validates the two DOCX files and forwards the original resume to Lever. It extracts the reviewed letter's printed paragraphs for Lever's comments field, preserving gaps between paragraphs and rejecting any letter whose document XML cannot be reproduced by the bundled renderer. Letter formatting and the letter file itself are not sent onward. It requests suppression of Lever's default candidate email with `silent=true`. Separate employer notification policies require independent review.
4. A successful response requires HTTP 200, an exact JSON acknowledgment with `ok: true` and a usable `applicationId`, followed by the employer's durable outcome write. Only then does the employer return HTTP 201 with the job ID, applicant attempt ID and receipt. The website verifies this response against its pending attempt. The application ID is provider evidence of API acceptance, with no claims about an interview, hiring decision or inbox delivery.

## Employer prerequisites

Use the [onboarding and revocation process](EMPLOYER_PROTOCOL.md). Verify a designated employer sandbox first, including its actual application fields, API region, response shape, data policy, abuse controls, consent, candidate identity rules, document processing and duplicate protection. A position requiring additional questions, login, individual consent, screening, a code or human verification stays on the hosted form. Never infer fields from the public posting.

An employer engineer can import `createLeverIntake(config)` on a compatible Node 24 host with this repository's locked dependencies. Bind the returned async Fetch handler only at the dedicated employer HTTPS URL `/jobs/{job}/careerkit/single`. Keep the original scheme, host, path and Origin available. Application authorization requires independent employer checks. CORS, the request Origin, the public approval reference and the browser's document review are insufficient to authenticate arbitrary network clients.

Supply all of the following from trusted employer configuration. Never accept these values from a feed, email, URL parameter or request body.

| Configuration | Contract |
| --- | --- |
| `grant` | Exact approved registry object with employer origin, company, public approval reference and expiry |
| `website` | One exact approved HTTPS site origin without a trailing slash |
| `job`, `title` | Published job identifier and exact public role title |
| `site`, `postingId`, `region` | Pinned Lever site slug, lowercase Lever posting UUID and either `global` or `eu` |
| `allow({job, postingId, method, headers, signal})` | Return true only after employer authorization, anti-abuse checks and rate limiting. Enforce a shared account-wide limit below Lever's documented two POSTs per second and adapt to lower limits. |
| `lookup({job, postingId, method, signal})` | Independently check the current approved binding, posting state and actual form configuration on each request. Return exactly `{postingId,title,step,fields}`. Use `ready` only with ordered `["name","email"]` or `["name","email","tel"]`. Return a stop step such as `closed`, `questions`, `declaration`, `verification`, `login` or `register` if needed. Deny stale or unavailable data. |
| `getKey()` | Read only from the employer's secret store. Lever requires the key in the outgoing provider request URL. Disable URL capture and request logging in applicable proxies, access logs, instrumentation, redirects and exception handlers. |
| `reserve({job, postingId, email, attempt, method, signal})` | Atomically and durably reserve both a unique attempt ID and a unique candidate per canonical Lever posting across all employer entry points. Email is NFC-normalized and lowercased. Recheck the employer's own identity rules and prior application records. True means an exclusive pending reservation exists. Reject both kinds of duplicates, including simultaneous calls and ambiguous prior attempts. Never automatically release a reservation on timeout or restart. |
| `record({job, postingId, attempt, status, receipt?})` | Commit a durable outcome for this attempt only and return true on success. Status is `submitted`, `rate-limited` or `unverified`. Restrict access to evidence. Never record the request body, files, secret URL or upstream error details in logs. |

Enforce body, duration, connection and processing limits on the employer host. The adapter limits multipart content to 2,020,000 bytes and each DOCX to 1,000,000 bytes. Its format checks are specific to this renderer. Maintain independent upload scanning, applicant privacy protections, data minimization, retention limits and erasure procedures. The employer must handle credential revocation and disable the endpoint when approval expires or is withdrawn.

## Failure and manual recovery

Lever documents [HTTP 429 handling](https://github.com/lever/postings-api#post-application-rate-limit). The adapter never queues or automatically retries a POST. A provider 429 records a rate limit outcome and returns 429 with a manually constructed hosted form address for the pinned job. The browser's v2 protocol treats an unsuccessful POST conservatively as unverified. The employer must provide a status check using the attempt ID and an accessible link to the hosted form on its public job page. Verify the outcome before any manual resubmission. Lost responses, contradictory data, timeouts and uncertain writes also require reconciliation. Automating a retry risks duplicates.

## Local verification

Run `node --test --test-isolation=none scripts/lever-intake.test.mjs`. Tests use an isolated reserved .test employer, loopback origin, synthetic DOCX documents and injected transport. The fixture mode requires an injected transport and rejects ordinary employer domains. Production configuration forbids overriding the pinned provider transport. These tests make no live provider requests. They cannot validate an employer's sandbox, real API acceptance, independent durable storage or notification behavior.
