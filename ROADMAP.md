# Roadmap

## Future brief · CareerKit Auto Apply

**Local simulation only in 0.6.43. [Compare the four paths](AUTO_APPLY_GAPS.md).** The [practice workspace](AUTO_APPLY_SIMULATION.md) exercises these choices with fixed examples. The actual sending feature, public scheduler and live connections remain outside this approval. The current per-job Apply flow and existing scheduling policy are separate.

### Applicant goal

I want to see which jobs would qualify, decide what may be sent on my behalf, and check what actually happened. Design an original AspirantsForYou experience using our own language, layout and interaction patterns. The observed Tsenta setup informs the questions to answer. Do not reproduce its interface.

### What the walkthrough showed

- The preview covered seven days. The stated run window covered jobs from the last 48 hours. These are different populations.
- In the observed enabled search, the preview showed zero excellent matches. Runs reported no applications sent by Auto Apply yet and displayed 2 PM as the next run.
- No actual run was observed. The display establishes neither execution nor the cause of any zero count. The scheduling logic, matching formula, submission mechanism and outcomes are unknown. The observed time and windows are examples, with no defaults decided for AspirantsForYou.

### Decisions to review before any live version

1. **Choose the jobs.** Reuse a saved search and filters. Make included and excluded keywords, match threshold and eligibility rules explicit. Explain why a preview result qualifies or is excluded. Label preview and run date windows separately.
2. **Choose what to send.** Select the resume version and tailoring mode. Show the information that would leave the device, the recipient and the applicable sending permissions. Require evidence for claims. Route missing facts and declarations to the applicant.
3. **Set controls.** Offer review before sending where supported. Allow automatic sending only after separate informed authorization on permitted routes. Set a daily cap, limit applications per company, set run times with a time zone and pause companies with interviews or offers. Preserve duplicate and human-verification safeguards.
4. **Review and enable.** Summarize the search, documents, exclusions, time window, schedule, limits and exact authority to send. Preview never submits. Require explicit consent before activation. Keep an obvious on/off control and show the next scheduled run separately from actual activity.
5. **See the result.** Keep run history with time, jobs considered, exclusions and reasons, drafts, pending input, attempts and confirmed receipts. Distinguish no run yet, no eligible jobs, paused, failed and unverified. Reserve Sent for a matching employer confirmation. Never infer delivery from a scheduled time, an enabled switch or a successful form fill.

The current workspace includes dashboard, Jobs, My Matches, application preparation, Autopilot, Applications, Studio, Cover Letters, Interview Preparation, Profile and Settings. See IMPLEMENTATION_PLAN.md and FEATURE_MATRIX.md for the current delivery sequence. Earlier milestones follow.

| Phase | Implemented | Remaining acceptance |
| --- | --- | --- |
| 0–1 | Legacy audit, rollback reference and static migration | Full accessibility review |
| 2 | We Work Remotely, Jobicy, Remotive, Remote OK, Canadian Himalayas testing roles and Remote First Jobs QA. Title presets, rolling and custom posting dates, regional indexes, filters and sponsorship evidence | Expand employer permissions and explicit workplace data, monitor publication latency |
| 3 | Resume versions, text/PDF/DOCX import, reviewed PDF and DOCX exports in three templates, job-specific drafts and baseline comparison | Deeper experience/qualification evidence |
| 4 | Chromium extension, local profile, one-time public job selection, application import, reviewed contact and DOCX attachment mapping | Live portal permission and validation, multi-step forms and custom upload widgets |
| 5 | Table, board, month calendar, in-app reminders, search, backup, CSV and local outcome import | Optional OS-level reminders and broader offer tracking |
| 6 | Local Auto Apply, ranked drafts and evidence, pause/resume, duplicate protection, extension review and outcome tracking | Production receipt validation, permitted employer integrations |
| 7–9 | Previous interview, career utility and sponsorship pages retired | Outside the three-section scope |
| 10–11 | CSP, bounded inputs, dependency audit, unit and smoke coverage | Full cross-browser, extension, security, privacy, load and accessibility validation |
| 12 | Static build, route metadata, quota controls and deployment notes | Monitor scheduled production refreshes and finish release acceptance |
