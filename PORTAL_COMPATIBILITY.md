# Desktop extension compatibility

**Website on phone and desktop.** For an eligible public Greenhouse listing, **Load from Greenhouse** requests just that description after disclosure. This separate website feature requires a current supported link, a matching public response and browser permission for the cross-origin read. No extension is required for that lookup. See [source limits](JOB_SOURCES.md).

This matrix describes controlled Chromium tests. Every external-looking URL in the tests is intercepted locally. No employer tenant, live submission, successful delivery, contractual permission, or mobile extension support has been validated. Applicants must check each employer’s rules and authorize access to the active tab.

| Portal | Public posting capture | Form and documents | Receipt handling | Verification coverage |
| --- | --- | --- | --- | --- |
| Greenhouse | Known board hosts and numeric job paths | Reviewed fields and two DOCX inputs on fixtures | Same-document, job-bound confirmation fixture | CAPTCHA before scanning and during the receipt check |
| Lever | Known job hosts and UUID posting paths | Reviewed fields and two DOCX inputs on the corresponding apply path | Same-document, job-bound confirmation fixture | Sign-in before a write, followed by a second-factor prompt |
| Ashby | Known job host and UUID posting paths | Reviewed fields and two DOCX inputs on the corresponding application path | Same-document, job-bound confirmation fixture | Verification during a write, separate application remains available |
| Workday | Selected public job paths only | Offline fixture adapter only. Real accounts and multi-step forms are manual. | Fixture only | No live account or verification testing |
| SmartRecruiters | Manual | Offline fixture adapter only | Fixture only | No live verification testing |
| iCIMS | Manual | Offline fixture adapter only | Fixture only | No live verification testing |
| Other permitted employer forms | Select public text manually on an approved origin | Standard controls on a single identifiable same-origin form. Custom widgets, hidden frames and unsupported uploads remain manual. | Record an observed outcome yourself or leave it unverified | The same visible-page guard applies to authorized form scans. |

Unsupported destinations have no form adapter. Use the local drafts and the employer’s official submission flow. A matching URL or a verified publisher does not establish permission to automate on any individual tenant.

## Human verification

1. Start a reviewed application from the toolbar. When a recognized CAPTCHA, login or MFA control appears, the extension stops processing this job. The toolbar shows a count of pending checks. Open **Verification needed** to see the employer, role and action.
2. Choose **Complete verification** from another tab to focus the original tab while it remains available. Verify the destination yourself, then complete the challenge on the employer site. The extension cannot solve challenges, handle credentials, or continue inside external authentication pages.
3. Return to the original form and reopen the extension. If the original tab closed, reopen the job yourself. Restore the matching approved application if you changed packs or restarted Chrome. Choose **I completed verification · recheck**. Permission, job binding, duplicate protection, daily and session caps, pauses and field review still apply. A continuing challenge leaves the reminder in place.
4. If filling was interrupted, review any existing fields manually. The extension will not retry writes or submit. Use the employer’s confirmation before recording a result. A missing receipt is never evidence of success. Cancelling a reminder for a started review preserves an unverified record and does not refund attempts.

The reminder stores the employer origin, job identifiers and label, a digest of the form path, timestamp, interruption type and review state locally. Only the current browser session holds the tab reference. Reminder entries contain no query, fragment, code, password, form values or document copies. The active application pack and previously approved review records retain their own storage lifetimes. Clear all extension data to erase these records and their duplicate protection.

The counter is a local badge, refreshed when the toolbar opens. Under **Profile, origins and queue**, desktop notifications are off by default. Enabling them requests only Chrome’s optional notifications permission. Alerts show a count for new verification reminders, items needing manual review or confirmations recorded. They include no forms, employers, titles, names or application links. These counts can appear on a shared screen. Disable notifications or clear extension data to stop alerts and remove the permission. The operating system can keep earlier notifications in its own history. There is no push service, persistent portal access or background polling.

There are up to 20 pending reminders. Standalone contact scans without an associated job stop without creating history. Redirects, custom challenges, inaccessible frames and widgets that remain present after verification can require manual completion. Keep the employer tab open when possible. No page state can be guaranteed after navigation or a restart.

## Reproduction

Run `node --test scripts/alerts.test.mjs` for mocked permissions, count-only payloads, revocation and reset. After the usual local extension build, run `node scripts/verification-smoke.mjs` for interruption and recovery, `node scripts/portal-smoke.mjs` for field mapping and duplicate guards, and `npm run test:paired` with the local paired package for the website handoff. These tests use synthetic applicants and never require real credentials. A receipt is eligible for automatic recognition only for a new, visible, job-bound confirmation in the original document following deliberate submission. Otherwise confirm it manually or mark the result unverified.

## Automatic submission in 0.6.3

None of the portal adapters above automatically submits. A public posting URL, permission to read it and permission to fill a form are three distinct things. None authorizes submission. The separate [employer protocol](EMPLOYER_PROTOCOL.md) was exercised with synthetic Chromium fixtures. The public registry is empty. Real employers require written permission, approved integration testing and a separately reviewed release.
