# Release the AspirantsForYou static assets

AspirantsForYou uses the existing public `madhukambampati/job-agent` repository. The production branch is `careerkit/migration`. The existing Cloudflare Worker `job-agent` serves static assets at [AspirantsForYou](https://job-agent.madhukambampatiqat.workers.dev/jobs/canada/). Toolkit and TechVisual are separate. No additional deployment project or domain is required.

## Build and verify locally

Use Node 24, npm and full Chromium. Run from the repository root in a clean checkout. Keep `CAREERKIT_ORIGIN` and Worker CI variables unset for loopback testing.

```sh
npm ci
npm run pages:build
npx playwright install chromium
npm run test:browser
npm run test:extension
npm run test:paired
python3 scripts/local-preview.py --port 4173
```

The local server applies the security headers and serves the static 404 page. Use `http://127.0.0.1:4173/jobs/canada/` and the local ZIP together. Port 4173 must be free for the paired tests. A plain Python HTTP server does not apply the deployment headers. Manual regression steps are in [the user guide](USER_GUIDE.md) and [test report](TEST_REPORT.md).

## Existing release path

1. Verify clean Git state, the intended diff, current remote revision, free quotas and the owner's approval for this release. Preserve any newer scheduled refresh marker on the remote. Never force push.
2. Push the reviewed commits to `careerkit/migration` only when approved. The Cloudflare connection starts the build automatically. No manual upload of the local ZIP or build directory is needed.
3. Cloudflare builds with `npm run pages:build` at the repository root and deploys with `npx wrangler deploy` using `wrangler.jsonc`. The build restores the current public snapshot, checks its digest, and refreshes only on eligible schedule requests. Build-time pairing uses the configured production origin. Keep credentials in the existing provider integration.
4. Check GitHub verification, both Worker checks where present, the public Jobs and application routes, header policy, fresh manifest and regional files. Verify the published extension checksum against the Help page. Exercise the new package on simulated portals with intercepted networking only. If the deployment and checksum do not yet agree, avoid installation and recheck edge propagation.
5. A website rollback, if separately authorized, uses the previous known-good version of this same Worker. Preserve the Git branch. Reconcile via a follow-up commit. Do not clear user data, purge public data indiscriminately, overwrite scheduled requests or enable paid overages.

A deployment republishes public files only. Never include local profile backups, application records, test recordings, private environment files or credentials. The unpacked extension is distributed through the existing static site. It is not a store release.

## Worker configuration reference

The December 13 deployment from the dashboard used Workers Builds. Use the existing dedicated `job-agent` project for this path. The checked-in `wrangler.jsonc` serves static assets from `dist` including the custom 404 page. Since 0.6.21 it also runs a small Worker for `/cloud/*` only (see ARCHITECTURE.md). Before that it had no Worker script, bindings, domain changes or scheduled runtime. No second project is required.

1. Keep `careerkit/migration` as the production branch. The project also builds previews with `npx wrangler preview`. Keep the empty `previews` block in `wrangler.jsonc` for this command. AspirantsForYou still checks the release branch before collecting data. The paired extension uses only the approved production host.
2. In Build configuration use the repository root, Node 24, build command `npm run pages:build` and deploy command `npx wrangler deploy`. Keep the Worker name `job-agent`. Check that the deployment identifies the new commit from the production branch. Retrying an old build can reuse an old commit. A missing pages:build script indicates a checkout or root directory mismatch.
3. The release branch uses [https://job-agent.madhukambampatiqat.workers.dev](https://job-agent.madhukambampatiqat.workers.dev/) for canonical URLs, the sitemap and exact-origin extension pairing. To move to another approved hostname, set `CAREERKIT_ORIGIN` in **build variables** to its exact HTTPS origin, rebuild, then reinstall the extension ZIP from that release. Only the paired origin allows a direct transfer. Reviewed JSON import remains available elsewhere.
4. Verify the homepage, /jobs/canada/, /feed/index.json, /apply/, /application-tracker/, /aspirantsforyou-extension.zip, a missing route (HTTP 404), the CSP and feed freshness. Keep other projects and account settings unchanged. Use `npx wrangler deploy --dry-run` after building to check packaging locally without uploading.

Workers Builds updates on pushes to the production branch, including bounded public feed requests from the scheduled job below.

[Cloudflare build settings](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) · [Production branch](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/)

## Alternative Pages Git integration

1. In Workers & Pages choose Create application, Pages, Connect to Git. Choose the existing `madhukambampati/job-agent` repository. Do not grant access to additional repositories.
2. Choose a unique project name such as `careerkit-preview`, production branch `careerkit/migration`, preset None, repository root, build command `npm run pages:build`, output `dist`, and environment variable `NODE_VERSION=24`. Do not use the repository's main branch as the AspirantsForYou release.
3. Disable builds from other branches on this project. Leave analytics, Functions, custom domains and paid services off. After Cloudflare assigns a stable hostname, set `CAREERKIT_ORIGIN` to that HTTPS origin to include canonical URLs and the sitemap. Keep the branch unchanged when retrying the build.
4. Confirm the deployed commit, free limits, and successful status. Verify the home page, a country, /apply/, /application-tracker/, /feed/index.json, a random missing route (HTTP 404), static headers and synthetic application checks. Roll back in this project's Deployments if checks fail. Never deploy the repository root, local browser profiles, or source credentials.
5. For a one-time dashboard direct upload only, use a ZIP of the contents of `dist` with index.html at its root. A direct upload project does not automatically rebuild from Git and cannot be converted in place to Git integration. Prefer the Git integration for ongoing updates.

## Feed refresh

GitHub runs schedules on the default branch. Keep only the AspirantsForYou workflow file in sync there. The application and `feed-request.json` stay on `careerkit/migration`. The workflow runs at minute 37 of even UTC hours, subject to GitHub scheduling delays. It runs only for this public repository on its default branch and uses the ephemeral GitHub token with contents write access. It never executes checkout code, installs packages, uses Cloudflare credentials or downloads private data.

The workflow checks the public manifest, skips recent requests, and updates only the small timestamp and failure counter via a SHA-checked GitHub file update. The connected Worker builds that commit. The marker does not attest to a successful deployment. Verify the Cloudflare build, `/feed/index.json`, `sourceChecks`, `failedSources`, and a versioned search index in production. If changing code, integrate any intervening marker commit normally. Never force push.

`npm run build` uses the local snapshot offline. `npm run pages:build` validates the branch, tests the code and produces a static site. In Workers Builds it reads the previous public manifest from the fixed production origin. Newer deployed data is recovered from bounded worldwide pages with strict path checks and a content digest, preserving discovery dates across clean checkouts. Only a fresh, outstanding marker can trigger source requests. Successful providers replace their rows as a unit. Failure metadata and cooldowns can change without changing the last successful timestamp. A failed build leaves the current Worker deployment in place. No scheduling is provided for an alternative Pages project.

GitHub often starts this schedule hours late, so the Worker has its own cron at minute 17 of even UTC hours. When the public list is at least 100 minutes old it calls a [Deploy Hook](https://developers.cloudflare.com/workers/ci-cd/builds/deploy-hooks/) for `careerkit/migration`. The hook address starts builds without a password, so the owner creates it in the Worker's build settings and saves it as the Worker secret `FEED_BUILD_HOOK`. Never put it in Git, a variable or a chat. Without the secret the cron does nothing. After 12 hours without a new list it tries once a day. A build refreshes the list when a marker is outstanding or the list is at least 100 minutes old, so an ordinary release can refresh it too.

To pause, delete the `FEED_BUILD_HOOK` secret and also **pause the GitHub schedule** by disabling the workflow in Actions or setting the repository variable `CAREERKIT_JOB_REFRESH` to `paused`. Pause on quota pressure or terms changes. After two consecutive requests without a newer successful check the schedule will refuse further builds. Review quotas, deployment access and source responses before using Run workflow on the default branch to restart. Do not bypass provider cooldowns. GitHub can disable schedules after extended inactivity. Verify the last run and freshness regularly.
