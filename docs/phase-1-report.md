# Phase 1 report · Baseline and safety

January 1, 2027 UTC · 0.6.71. Test counts are in [the test report](../TEST_REPORT.md).

## Baseline checks

| Check | Result |
| --- | --- |
| One job, one record | A review saved for the same link updates one record. When the same job arrives from a job board and from the employer, Tracker offers to merge the leftover draft. The applicant confirms it. |
| Application details | Shows the contact details, answers to copy yourself for work permit and sponsorship, and a button that copies the letter text. |
| No claim of automatic sending for everyone | The public site says to open the employer's form and submit there. Automatic applying exists only for the paired owner. |
| Resume limits | One wording: up to 5 MB for matching and drafting, PDF or DOCX under 1 MB for the original file sent to employers. |
| Match evidence | Supported terms quote the resume. Related terms are shown apart and earn no credit. A term without evidence reads as no evidence, not as a missing skill. |
| Dashboard and Tracker | Both read the same records. |

## Safety controls

- **Stop everything** in Apply, Settings ends new applications, waiting applications, approved forms, Auto-apply and the extension queue. The service checks it again just before Submit. An application that was already submitted cannot be called back.
- Auto-apply keeps its own pause and off controls. Gmail reply alerts keep their own disconnect control.
- Auto-apply is off until the owner starts it on their own device. There is no public Auto-apply code path, so no public flag was added for one. Outlook sign-in stays off without its build setting.

## Not done as written

- **Event telemetry.** The project promises no trackers. Counts and history stay in the applicant's browser and, for the owner, in the private service.
- **Flag for the hiring manager search.** It is already public and only opens searches or reads public postings, so it stays on.
