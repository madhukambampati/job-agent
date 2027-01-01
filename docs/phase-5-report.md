# Phase 5 report · Live hardening

January 1, 2027 UTC · 0.6.72. Covers everything that does not need accounts.

## Changed

- Apply shows how many applications were sent or are waiting against the daily and 30-day limits.
- **Disconnect other devices** in Apply, Settings removes a lost phone or laptop at once. Before this, a lost device kept its access.
- [The runbook](runbook.md) covers stopping, rolling back, common failures, backups and retention.
- New checks run before every release. They look for credentials in files, logging, text that could run as code, extension permissions and the page security policy.

## Evidence

| Check | Result |
| --- | --- |
| One applicant at 50 a day | Passed with a made-up employer. See [phase 3](phase-3-report.md) |
| 50 visitors at once | 2,550 page file requests from a local copy, no failure. The public pages made no call to a server of ours and sent nothing. This does not measure Cloudflare |
| Hostile text | Scripts placed in saved records, a job form and links stayed text and made no request |
| Credentials | None found in tracked or new files |
| Extension | Open tab only. Its own pages cannot reach the network |
| Export, delete, restore | Browser tests cover Profile, Tracker and Inbox |

## Not done, and why

- **Accounts, synced queues and limits for each user.** They would store applicants' data with us. The owner decided against holding customer data.
- **Error tracking service.** The project promises no trackers.
- **Live load test.** It would use the shared free quota of the real site.
- **Independent security review.**
