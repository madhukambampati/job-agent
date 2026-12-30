# Auto Apply practice · local 0.6.42

**Fictional jobs, documents, attempts, mail and receipts only.** There is no live send path in this file. Use only the supplied examples. Reloading the file or choosing **Reset demo** clears searches, approvals and history. The website, its Review queue, the private owner service and this practice session are separate.

## Open the practice workspace

With the existing dependencies available, run `npm run simulate:auto` at the repository root. Open `practice-local/Auto-Apply.html` as a local file in a desktop browser. You can also open a downloaded copy directly. The page requires JavaScript and a `file:` URL. No server, extension, sign-in or network is needed. Never put the file in a web build.

## Walk through one plan

1. Keep **QA & testing**, **Canada**, **QA automation**, **Honest** and the default 70% threshold. Expand a job to compare source evidence, gaps, resume and letter. The score always uses the standard sample resume. Try **Off** or **Aggressive** to see how the wording changes.
2. The initial seven-day preview has nine matches. Eight qualify for the 48-hour list, including a manual-only employer. **Show exclusions** explains the older job, duplicate, company holds and filters. **Save search** remembers up to eight plans in this open tab.
3. Leave **Review every draft** checked. Select **Review plan**, check the acknowledgement, then **Enable simulation**. This alone creates zero attempts. **Advance to next run** moves the sample clock to 09:00 Toronto time and creates eight records. **Run now** uses the current sample time.
4. In **Tracker**, approve the Maple Example SDET. Expect mock receipt `DEMO-01-QA-1`. Approve River Example. It stays **Unverified**. Follow the **Applied** message from **Inbox** back to Tracker. The category does not prove submission. **Check mock receipt** recovers `DEMO-01-QA-2` with the counter still at two attempts.
5. Approve Quartz Example and check once. It remains **Unverified** with no second attempt. Birch Example needs a fictional notice period and Lake Example needs a simulated human check. Each still needs approval afterwards. Willow Example rejects the request. Harbour Example is manual only and has no external link.
6. The default daily cap is five attempts with two per company. All attempts consume slots. Once a company has an attempt, another role there requires the same standard sample resume, even after a plan change. Use **Runs** to inspect decisions, counts and the original plan. Advance the clock across midnight to renew capacity. A stale pending draft expires after 48 hours. **Pause** blocks approvals and runs. **Stop & edit** cancels pending work and retains attempt and lookup history.

## Try automatic simulation

Reset the demo. Choose **Development** and the **Software development** resume. Clear **Review every draft**, review the plan and check both confirmations. Enable and click **Run now**. Expect two mock attempts. Run again and verify the total stays at two. There is no unattended execution.

## Boundaries and verification

- The sample clock starts December 30, 2026 at 08:50 in Toronto. A plan takes one to four local run times. Missing spring clock slots are skipped and the repeated fall slot runs once. Runs advance only on a click. Reset after 100 runs.
- The fixture set has 15 rows representing 14 postings and two fictional resumes. Real matching, document preparation and message categorization run locally. Simulated outcomes come from fixed scenarios. There is no real identity check, mailbox, employer connection, persisted applicant database or background scheduler.
- `npm run test:simulation` builds the file and runs its Chromium checks with an existing Playwright browser. `npm test` covers matching, consent, expiry, holds, limits, state transitions and receipt binding. The release audit rejects the practice workspace marker in web scripts and HTML. The isolated build checks module boundaries, uses inline content hashes and forbids network connections.
- Real pilots need independent approvals in [PILOT_CHECKLIST.md](PILOT_CHECKLIST.md). Neither pilot authorizes unattended sending.
