# CareerKit on Cloudflare Pages

Use a separate Pages project for CareerKit in the existing account. Toolkit, TechVisual, AppDoctor, the repository default branch and their configuration are independent.

## Git integration

1. In Workers & Pages choose Create application, Pages, Connect to Git. Choose the existing `madhukambampati/job-agent` repository. Do not grant access to additional repositories.
2. Choose a unique project name such as `careerkit-preview`, production branch `careerkit/migration`, preset None, repository root, build command `npm run pages:build`, output `dist`, and environment variable `NODE_VERSION=24`. Do not use the repository's main branch as the CareerKit release.
3. Disable builds from other branches on this project. Leave analytics, Functions, custom domains and paid services off. After Cloudflare assigns a stable hostname, set `CAREERKIT_ORIGIN` to that HTTPS origin to include canonical URLs and the sitemap. Keep the branch unchanged when retrying the build.
4. Confirm the deployed commit, free limits, and successful status. Verify the home page, a country, /autofill-extension/, /feed/index.json, a random missing route (HTTP 404), static headers and synthetic application checks. Roll back in this project's Deployments if checks fail. Never deploy the repository root, local browser profiles, or source credentials.
5. For a one-time dashboard direct upload only, use a ZIP of the contents of `dist` with index.html at its root. A direct upload project does not automatically rebuild from Git and cannot be converted in place to Git integration. Prefer the Git integration for ongoing updates.

## Feed refresh

`npm run build` is offline and publishes the current checked snapshot. `npm run pages:build` also checks the release branch, refreshes the job feeds if the committed snapshot is at least six hours old and runs TypeScript and tests. Publication is one complete static build. A failed refresh or build must leave the last successfully deployed site live. Do not trigger frequent rebuilds. Source calls are capped per run and Remotive recommends no more than four per day.

Scheduled GitHub workflows run only from the repository's default branch. The opt-in schedule in `.github/workflows/job-refresh.yml` is inactive on this feature branch alone. To activate after the Pages project is verified, install that workflow alone on the default branch and configure **one** mode:

- **Publish** — create a deploy hook scoped to the new CareerKit Pages project and branch. Save it as GitHub Actions secret `CAREERKIT_PAGES_DEPLOY_HOOK`. Set the repository variable `CAREERKIT_JOB_REFRESH` to `publish`. A scheduled POST asks Pages to run the build above. Hook acceptance alone does not prove a successful deployment. Check the live manifest.
- **Artifact review** — set the variable to `enabled` instead. Only a public-data artifact is generated. No publication occurs.
- **Paused** — remove the variable, including whenever source rules, free quotas or hosting permissions are uncertain.

Do not commit hook URLs or tokens. Revoke a leaked hook in the CareerKit project. Times in the cron expression are UTC. The twice-daily interval may be delayed by GitHub or the sources. Pages builds start from the committed feed, so first-discovery history between builds is limited to jobs in that baseline. No scheduled process can see user career information.
