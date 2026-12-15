# CareerKit on Cloudflare

## Existing job-agent Workers project

The December 13 deployment from the dashboard used Workers Builds. Use the existing dedicated `job-agent` project for this path. The checked-in `wrangler.jsonc` serves static assets from `dist` including the custom 404 page. It has no Worker script, bindings, domain changes or scheduled runtime. No second project is required.

1. Keep `careerkit/migration` as the production branch. The project also builds previews with `npx wrangler preview`. Keep the empty `previews` block in `wrangler.jsonc` for this command. CareerKit still checks the release branch before collecting data. The paired extension uses only the approved production host.
2. In Build configuration use the repository root, Node 24, build command `npm run pages:build` and deploy command `npx wrangler deploy`. Keep the Worker name `job-agent`. Check that the deployment identifies the new commit from the production branch. Retrying an old build can reuse an old commit. A missing pages:build script indicates a checkout or root directory mismatch.
3. The release branch uses [https://job-agent.madhukambampatiqat.workers.dev](https://job-agent.madhukambampatiqat.workers.dev/) for canonical URLs, the sitemap and exact-origin extension pairing. To move to another approved hostname, set `CAREERKIT_ORIGIN` in **build variables** to its exact HTTPS origin, rebuild, then reinstall the extension ZIP from that release. Only the paired origin allows a direct transfer. Reviewed JSON import remains available elsewhere.
4. Verify the homepage, /jobs/canada/, /feed/index.json, /apply/, /application-tracker/, /careerkit-extension.zip, a missing route (HTTP 404), the CSP and feed freshness. Keep other projects and account settings unchanged. Use `npx wrangler deploy --dry-run` after building to check packaging locally without uploading.

Workers Builds updates on pushes to the production branch, including bounded public feed requests from the scheduled job below.

[Cloudflare build settings](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) · [Production branch](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/)

## Alternative Pages Git integration

1. In Workers & Pages choose Create application, Pages, Connect to Git. Choose the existing `madhukambampati/job-agent` repository. Do not grant access to additional repositories.
2. Choose a unique project name such as `careerkit-preview`, production branch `careerkit/migration`, preset None, repository root, build command `npm run pages:build`, output `dist`, and environment variable `NODE_VERSION=24`. Do not use the repository's main branch as the CareerKit release.
3. Disable builds from other branches on this project. Leave analytics, Functions, custom domains and paid services off. After Cloudflare assigns a stable hostname, set `CAREERKIT_ORIGIN` to that HTTPS origin to include canonical URLs and the sitemap. Keep the branch unchanged when retrying the build.
4. Confirm the deployed commit, free limits, and successful status. Verify the home page, a country, /apply/, /application-tracker/, /feed/index.json, a random missing route (HTTP 404), static headers and synthetic application checks. Roll back in this project's Deployments if checks fail. Never deploy the repository root, local browser profiles, or source credentials.
5. For a one-time dashboard direct upload only, use a ZIP of the contents of `dist` with index.html at its root. A direct upload project does not automatically rebuild from Git and cannot be converted in place to Git integration. Prefer the Git integration for ongoing updates.

## Feed refresh

GitHub runs schedules on the default branch. Keep only the CareerKit workflow file in sync there. The application and `feed-request.json` stay on `careerkit/migration`. The workflow runs at minute 37 of even UTC hours, subject to GitHub scheduling delays. It runs only for this public repository on its default branch and uses the ephemeral GitHub token with contents write access. It never executes checkout code, installs packages, uses Cloudflare credentials or downloads private data.

The workflow checks the public manifest, skips recent requests, and updates only the small timestamp and failure counter via a SHA-checked GitHub file update. The connected Worker builds that commit. The marker does not attest to a successful deployment. Verify the Cloudflare build, `/feed/index.json`, `sourceChecks`, `failedSources`, and a versioned search index in production. If changing code, integrate any intervening marker commit normally. Never force push.

`npm run build` uses the local snapshot offline. `npm run pages:build` validates the branch, tests the code and produces a static site. In Workers Builds it reads the previous public manifest from the fixed production origin. Newer deployed data is recovered from bounded worldwide pages with strict path checks and a content digest, preserving discovery dates across clean checkouts. Only a fresh, outstanding marker can trigger source requests. Successful providers replace their rows as a unit. Failure metadata and cooldowns can change without changing the last successful timestamp. A failed build leaves the current Worker deployment in place. No scheduling is provided for an alternative Pages project.

**Pause** by disabling the workflow in Actions or setting the repository variable `CAREERKIT_JOB_REFRESH` to `paused`. Pause on quota pressure or terms changes. After two consecutive requests without a newer successful check the schedule will refuse further builds. Review quotas, deployment access and source responses before using Run workflow on the default branch to restart. Do not bypass provider cooldowns. GitHub can disable schedules after extended inactivity. Verify the last run and freshness regularly.
