# Auto Apply · What the rehearsal can establish

## 0.6.78 · Review queue

The interactive draft queue now summarizes the selected limits, supports a 48-hour lookback and can skip companies with a scheduled or completed interview or an offer. The global interview pause remains on by default. Company holds do not consume daily slots. Repeated successful refreshes of one release on the same tab rotate unused detail page slots and prioritize waiting jobs. A waiting list that fills the page budget can still postpone new jobs. The cursor is in memory. Reloading starts a new scan. Coverage depends on the authorized feed, job descriptions and timestamps. These checks do not authorize unattended sending.

The [offline practice file](AUTO_APPLY_SIMULATION.md) has no route to a real employer or mailbox. At the reviewed baseline `c58a4db`, public employer delivery and Outlook are disabled. No live delivery or Microsoft authorization has been verified.

## Four distinct paths

| Path | What actually happens |
| --- | --- |
| Offline practice | `scripts/simulate-auto.mjs` builds a standalone file. `simulation/fixtures.mjs` uses the app’s scorer and document preparation on two fictional resumes and 15 sample rows. `simulation/engine.mjs` compares a seven-day preview with a 48-hour run window. A click runs the rules or advances a virtual clock. Fixed scenarios produce questions, mock receipts, one simulated lookup and categorized sample messages. Reload clears all history and deduplication. |
| Website Review queue | `web/auto-apply.tsx` and `web/lib/auto-session.ts` use local settings, feed checks, ranking and drafts. A refresh, saved handoff or prepared document gives no authority to submit. Ordinary ATS links require the applicant to finish on the employer site. |
| Approved per-job intake | `web/lib/single-delivery.mjs` requires a dedicated published route, separate intake and website grants, a fresh review and a deliberate approval. It reserves an unverified Tracker record before dispatch. Where supported, a tab-bound receipt check can reconcile an uncertain attempt without resending. Neither autofill nor a message classified as Applied proves receipt. |
| Private owner service | `cloud/match.mjs` and `cloud/worker.mjs` have separate owner-only rules, cloud storage and alarms. Their Canadian QA filters and weekly company limits differ from the simulator’s rules. They confer no public permission or evidence of live success. |

**Local owner pause fix.** At `c58a4db`, stopping during a stubbed preparation could still reach the mock submit step. The local worker now checks the plan revision before and after preparation and again after reserving the attempt. Old plans without a revision appear paused. Stale prepared work needs manual attention. Pause cannot recall an issued request, so its receipt or unresolved reservation must survive. These are in-memory tests in `scripts/auto-apply-cloud.test.mjs`. Hosted timing and live behavior remain unverified.

## What would still be needed

1. **Independent pilots.** Follow [PILOT_CHECKLIST.md](PILOT_CHECKLIST.md). Lever needs written rights, a non-hiring posting and employer-hosted controls. Outlook needs its own administrator, synthetic mailbox and explicit delegated read consent. Neither pilot authorizes unattended delivery.
2. **New consent and operating model.** Define the permitted recipients, approved fields and document versions, expiry, revocation, retention, execution device and cost limits. Keep per-job review until separately authorized. A local file cannot run while the device is off.
3. **Real workflow integration.** Connect current listings and reviewed profiles to durable job identities, cross-session duplicate reservations, caps, company holds and actual Tracker history. Revalidate eligibility and authority just before dispatch. Pause for missing facts, declarations and verification. Test restart, cancellation, stale jobs and partial failures with controlled fixtures before any separately approved rollout. Require an independently matched receipt or retain the unverified state without replay.
