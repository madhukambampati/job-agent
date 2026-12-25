# AspirantsForYou employer pilot

**Status · No live employer is connected for automatic submission.** This is an invitation draft and an acceptance checklist. No request has been sent. An employer or authorized platform must approve participation before any live integration. There is no fee or new AspirantsForYou service to provision.

## Invitation draft

**Subject — Request for a supervised AspirantsForYou application integration pilot**

Hello recruiting and integration teams,

We’d like to explore a small pilot with your recruiting team. AspirantsForYou helps applicants prepare a resume and cover letter on their own device. For an approved pilot, each applicant would select the exact jobs and documents and authorize a limited batch in desktop Chrome. Your hiring system would receive each application directly.

Separately, could your team permit public display of a complete job description, including scheduled refreshes and temporary static copies? Please specify required attribution and how to remove withdrawn jobs.

Could you confirm whether your organization and hiring platform allow this workflow? If so, please identify the integration owner and a non-production environment where we can validate it using synthetic data. Please include the permitted roles, fields, limits, retention requirements, approval period and a way to suspend access immediately. We can share our [technical requirements](https://github.com/madhukambampati/job-agent/blob/careerkit/migration/EMPLOYER_PROTOCOL.md) for your review.

We will keep jobs requiring account access, identity verification, individual screening or legal declarations in the applicant’s hands. We won’t use real applications for testing. Please use an agreed private channel for any confidential documentation. No production credentials are needed.

Thank you,
The AspirantsForYou team

## Evidence to keep privately

- [ ] Verify the representative and their authority over both the employer and any underlying platform. Confirm in writing that application submission by the applicant’s local extension is permitted.
- [ ] Scope the exact dedicated origin, jobs, terms, permitted contact fields and files, request rate, retention, acceptance dates and revocation contact. Verify the public approval reference independently.
- [ ] Confirm an isolated staging tenant and a plan for synthetic test records to be removed. No live credentials or real applicant data.
- [ ] Verify the exact Chrome extension origins permitted by the tenant. Unpacked IDs vary by installation. Agreement and a working endpoint are both required. Use the [protocol](EMPLOYER_PROTOCOL.md) to evaluate compatibility.
- [ ] Record browser version, extension version and checksum, fixture IDs, actual intake results, tenant-side evidence and both parties’ sign-off. Keep all contracts and private logs out of Git.

## Acceptance checks in the authorized sandbox

| Check | Required evidence |
|---|---|
| Discovery | Verify publication and delivery approvals independently. Expiry removes the posting at the next verified rebuild. An incomplete description cannot enable an automatic review. |
| Paired review | Only the intended desktop extension tab can load the reviewed draft. No employer request until consent. No private fields in the URL. |
| Normal application | Exactly one record with the intended job, reviewed contact fields, two readable DOCX files and a matching receipt in Tracker. |
| Permission withdrawn, wrong job or inactive listing | No documents sent. Prove that both preflight and upload reject expired or withdrawn approvals. |
| Verification, login, screening or consent | No automatic application. Applicant can use the manual route. |
| Connection interrupted after upload | Application stays unverified. Check employer records. No client retry. |
| Duplicate attempt, second tab or restart | No second application. Verify server-side deduplication independently. |
| HTTP 429 and employer limits | Client stops that employer, enforces a cooldown and respects the agreed request ceiling. |
| Pause, stop, erase and interview pause | No later send. A request already sent cannot be recalled. |
| Privacy | Only the dedicated employer endpoint receives the approved data. No analytics, credentials, unexpected redirects or candidate information in logs. |

**Release decision.** Keep the registry empty for any employer without complete evidence. When the first integration passes, review the activation diff and release checks with the owner. Production delivery stays outside pilot testing.
