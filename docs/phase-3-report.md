# Phase 3 report · Approved applications

January 1, 2027 UTC · 0.6.72. This phase covers the owner's private service and extension. There is no automatic Submit for the public.

## Changed

- **Limits.** 5 a day by default. At most 50 in 24 hours and 600 in 30 days. Apply shows how much is used.
- **One application for each company in 30 days.** The owner can choose 14, 30, 60 or 90. Applications sent by hand or with another tool count too. A job that closed or never opened does not. The list of matching jobs names the companies that are waiting.
- **What happened.** Each application keeps its steps with the time of each. Results by application system count confirmed, not confirmed, needs you and failed.

## Evidence

| Milestone | Result |
| --- | --- |
| 30 made-up forms, 95% of required fields | 30 of 30 filled. Greenhouse 106 of 106, Ashby 96 of 96, Lever 66 of 66 required fields |
| Unknown question | One more form for each system stopped and listed the question |
| 50 a day | With a made-up employer and clock, 50 ran one at a time and each was sent once. The next was refused until the day had passed |
| Stop switch | Stopping after 5 of 20 sent nothing more. The rest continued after it was turned on again |
| Kill switch, duplicates, human checks | Covered in the service and browser tests |
| One real or sandbox submission for each system | **Not met.** Two real attempts ended at a human check and an emailed code. None is confirmed. Another needs the owner's approval for that job |

## Risks

- The made-up forms follow the public layout of each system. Real employers add their own questions, so real accuracy will be lower.
- The free cloud browser has about 10 minutes a day. It cannot reach 50 applications.
- A CAPTCHA, login or emailed code always needs the applicant.
