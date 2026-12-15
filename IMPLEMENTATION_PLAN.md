# CareerKit delivery plan

## Version 0.6.1 · Authorized batch submission

The employer protocol, restricted build, reviewed application export, local submission page, no-retry state transitions and outcome import have fixture coverage. Activation is separately gated by [employer acceptance](EMPLOYER_PILOT.md). The production extension remains unable to contact an employer endpoint. No live candidate submissions are part of testing.

Use the original repository, branch `careerkit/migration`, and existing job-agent static Worker. Keep the previous release recoverable and keep every profile local. Treat a permitted integration and evidence of outcome as separate release gates.

| Phase | Work and acceptance check |
|---|---|
| 1 | Inspect old branches and static release. Rebuild baseline in isolation, exercise one resume through Jobs, mobile and paired extension. |
| 2 | Recover eligible Remote OK rows, verify combined filters against actual source fields, preserve snapshots and expose per-source health. |
| 3 | Publish responsive workspace routes, dashboard from local activity, actionable job cards, match filters, presets and keyboard navigation. |
| 4 | Review candidate profiles and defaults, edit factual documents, compare original and revised versions and export them. |
| 5 | Connect paired Jobs to approved desktop tabs, validate consent and site scope and document portal coverage. |
| 6 | Persist queue, preferences and caps. Prove stop, pause, dry run and safe recovery. |
| 7 | Retain individual human-verification tasks. Verify no authentication, CAPTCHA or declaration automation. |
| 8 | Present actual local activity, reminders, weekly totals and confirmed or uncertain submissions. |
| 9 | Add interview practice, comparisons and skill gap support. Cross-check competitive research. |
| 10 | Run static, browser, extension, controlled portal and privacy regression tests. Record gaps and release blockers. |
| 11 | Publish validated static changes on the existing URL only as directed. Verify the deployed assets, feed and ZIP. Preserve the previous version for rollback. |
