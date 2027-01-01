# Runbook

For the site owner. [Release steps](../DEPLOYMENT.md) and [pilot rules](../RELEASE_OPERATIONS.md) have the detail.

## Stop applications

1. Open Apply, Settings and choose **Stop everything**. It covers single applications, approved forms, Auto-apply and the extension queue.
2. If the site does not open, go to the Cloudflare dashboard, open the `job-agent` Worker and roll back or disable it. Waiting applications expire by themselves after 2 days at most, or 14 days in the extension queue.
3. An application that was already submitted cannot be called back. Contact the employer.

## Undo a release

1. In Cloudflare, open `job-agent`, Deployments, and roll back to the last good version.
2. Add a commit that reverts the change on `careerkit/migration`. Never force push. The next push deploys.
3. Check the home page, Jobs, Apply, Tracker and the extension checksum on Help.

Applications, limits and history are in the Durable Object, not in the release. A rollback does not bring back or repeat an application.

## When something looks wrong

| Sign | Do this |
| --- | --- |
| "Not confirmed" | Look for a receipt email or the employer's page. Do not apply again before that |
| Many "Failed" on one system | Pause Auto-apply. The employer's form probably changed |
| "Needs you" with a human check | Finish that form by hand |
| Jobs are old | Check the last run of the job refresh in GitHub Actions. The last good list stays online |
| Daily browser time used up | Wait for the next day. Nothing is charged |
| A connected phone or laptop is lost | On another connected device open Apply, Settings and choose **Disconnect other devices**. Then connect the desktop extension again |

There is no error tracker, because the project promises no trackers. Failures show in Apply, in GitHub Actions and in the Cloudflare dashboard.

## Backup and restore

Profile, Tracker and Inbox each have their own backup and restore buttons. They hold personal data, so keep the files private. Browser tests restore each one.

## Limits and retention

| Data | Where | How long |
| --- | --- | --- |
| Resume, profile, Tracker, email | The applicant's browser | Until they clear it |
| Resume and answers for one application | Owner's private service | Until the first outcome, one day at most while waiting for approval |
| Resume and answers for Auto-apply | Owner's private service | Until it is turned off |
| Finished application records without answers | Owner's private service | 30 days |
