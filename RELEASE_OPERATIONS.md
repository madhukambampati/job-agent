# One job at a time · operating the disabled release

**Local checks only.** No environment, provider, credentials, mailbox, live monitoring, scheduled task or deployment is created by the checks below. The website currently allows zero public employer submissions and has no Outlook callback. The separate owner workflow keeps its existing authentication, limits and approval boundaries. A portal link, extension fill, Inbox category or successful build cannot establish submission.

## Preflight and change detection

### Preparing a future 0.6.43 pilot

Follow the [Lever upgrade procedure](LEVER_INTAKE.md#pilot-compatibility-from-0643). Drain older writers first. Check a paused test copy, retained receipts, blocked legacy slots, duplicate guards, throttle and the new processing contract before an operator authorizes a test window. An old backup cannot replace a ledger that has newer attempts.

Separately, any future deployment of the private Worker will show legacy automatic plans without revisions as paused. Stale jobs require manual attention. Explicit owner action would be required to resume. Never reactivate a plan as part of a test or rollback. A pause after dispatch cannot recall a request.

### Upgrading the employer pilot from 0.6.39

For an approved host only, stop every writer, retain the operator pause, take a transactionally consistent private snapshot and test its restoration offline. Reopening the earlier control table upgrades it paused and consumes unused pending dispatches. Reconcile unresolved attempts and verify retained receipts, candidate exclusions, cross-process pause and read-only recovery in the authorized sandbox before an operator enables anything. A throttle on metadata or submission requires investigation across all clients of that employer.

If checks fail, keep the host paused. Roll back static assets separately. Do not run an old writer without the new pause checks, restore over newer evidence, reset the ledger or replay a POST. Reconcile any newer attempts against authoritative employer records first. Monitor only aggregate pause, timeout, throttle, unverified and recovery counts. Never log raw messages, identity, proof, documents, answers or request bodies.

Use an isolated checkout and a clean local build with installed dependencies and no provider configuration. The [validation checklist](INTEGRATION_VALIDATION.md) covers browser scenarios and external authorization. Do not run these checks alongside a rebuild.

```sh
node --test --test-isolation=none scripts/per-job-readiness.test.mjs
node scripts/per-job-readiness.mjs --json
```

- Expect exit code zero, `scope` equal to `offline-static-only`, zero employer counts, `outlook` false and no failures. The default local ZIP uses loopback pairing. Keep that ZIP local.
- The checker rejects unexpected grants, test mode, stale or broadened policies, extra provider workers, callback leftovers, an apparent client identifier in the worker, missing hashed asset references and mismatched page or extension metadata. It also rejects unexpected file types and symlinks. It compares against the current source and requires a separate review of any source change to permissions. It cannot prove the absence of sensitive content, the correctness of arbitrary JavaScript or the behavior of an active CDN.
- For a **separately approved production candidate**, add `--release` to require the existing production extension origin. This flag checks an existing artifact offline. It never changes its pairing or deploys it. The local loopback build should fail this stricter test. An independently approved integration needs a new reviewed release policy and its own test cases before these gates can allow it.
- Keep the reviewed Git revision, test results, toolchain, version, UTC time and `artifactSha256` outside the public artifact. The digest covers the entire static tree, including names, ZIP bytes and public feeds. Compare the **same frozen artifact** after transfer or during rollback. Rebuilding or refreshing a feed can produce a different digest. The static digest does not cover Worker code, database state, credentials, bindings, runtime settings or external grants. Record the corresponding Worker version and storage compatibility separately in an access-controlled release log.

```sh
node scripts/per-job-readiness.mjs --json --expect-sha256="$REVIEWED_DIGEST"
```

Use a prior independently retained digest. Any missing check, wrong digest or nonzero exit stops promotion. Never use a fresh digest of the suspect artifact as its own expected value. Repeat with `--release` for the production variant. The script prints static counts, version, pairing type, digest and fixed diagnostics. It does not print artifact content or request data. Operators run this check manually. Hosted CI and deployment behavior remain unchanged.

## Isolated staging requirements

1. Keep the current mock suite offline with synthetic jobs, documents and messages. Use a disposable browser profile and isolated storage. Never repurpose a signed-in profile, paired owner device, production database or existing grant. Simulation builds stay outside the release tree.
2. Before any external step, obtain separate owner approval, written employer and provider permission, a non-hiring test requisition and an isolated test tenant. The [employer guide](LEVER_INTAKE.md) and [mail guide](MAIL_PROVIDER.md) describe prerequisites. If these cannot be isolated with zero spend and no notifications or downstream actions, remain on fixtures.
3. Use separate HTTPS origins, private test storage, extension packaging and explicit network allowlists. No connection to production Worker bindings or owner queues. Enforce request size and upload scanning, account and provider quotas, anti-abuse checks and short retention. Disable request/body capture and session replay throughout the proxy, host, intake and error tooling. Review infrastructure log defaults before any sandbox data leaves the browser.
4. In a later approved sandbox, independently validate the job, submitted fields, exact reviewed attachments or documented conversion, receipt and provider count. Verify a single approved send with a dropped client response recovers by lookup. A missing upstream receipt must remain uncertain. Check revocation, multiple tabs, offline interruption, exhausted limits and unsupported portals. Verify Outlook separately with pre-seeded synthetic messages, explicit consent and no send permission. A selected email must leave Tracker status untouched. Require a rollback rehearsal before release.

## Monitoring and stop rules

No applicant telemetry is installed. During supervised test windows use the local preflight, synthetic browser assertions, provider-side aggregate totals where separately authorized and a redacted operator checklist. Observe each run before testing another send. Keep no raw requests, screenshots of applications, mailbox subjects, email addresses, document contents, identifiers, proof values, request URLs or access material in logs. Do not join low-volume metrics across users. Any production monitoring needs its own privacy review.

| Observation | Required response |
| --- | --- |
| Unexpected destination, wrong applicant/job, unapproved send, duplicate provider record, mismatched receipt, access leak or changed permission | Stop the affected integration immediately. Preserve only the minimum incident evidence in the authorized system and involve the responsible operator. |
| Provider timed out after forwarding, receipt missing, storage write failed or tracker differs | Keep the reservation and the uncertain state. Use read-only receipt lookup or authorized provider reconciliation. Never resend for diagnosis. |
| Revoked or expired grant, CAPTCHA, unsupported fields, unavailable service, quota alarm or rate limit | Stop new sends for the affected path. Offer manual completion **only before a send was attempted**. If an attempt may have occurred, direct the applicant to verify first. Never switch to a paid fallback. |
| Wrong mailbox, unexpected scope, cancellation, parser fault or token rejection | End the session. Stop the pilot on scope or identity mismatch. Keep the local file import fallback and leave Tracker unchanged. |
| Missing page chunk, static digest drift, stale callback or worker policy | Freeze promotion, check the exact artifact and release history, and repeat the isolated browser tests. |

## Rollback after explicit operator authorization

1. Freeze further releases and new submissions at the affected intake before reverting web code. The employer must be able to deny new sends independently of cached pages or old extensions. Retain read-only receipt lookup only if it is still authorized. If access must be revoked, reconcile outstanding attempts through the employer. Never bypass owner checks or replay work.
2. Compare the prior approved artifact and compatible source with the retained digest and production preflight. For older revisions, use the reviewed checks appropriate to that version. Verify Worker bindings, migration compatibility, queue formats and employer ledger schema separately. If compatibility cannot be established, keep delivery disabled and use an approved forward repair.
3. Restore the known compatible application version and static assets together through the existing host's approved version controls. Keep the current durable ledger, unique reservations, owner queue and local Tracker intact. Never restore a pre-send database snapshot over new attempts, rotate the duplicate identity key casually, force-push Git history or clear user data. Roll back provider permission changes separately through the respective administrator. Removing a callback alone does not revoke consent.
4. After additional authorization for any live check, inspect passive page navigation and policy headers only. Rehearse sends and receipt checks solely in approved isolation. Reconcile every uncertain outcome before reopening, document the incident and require owner sign-off. No operator action or live validation has been performed by this runbook.
