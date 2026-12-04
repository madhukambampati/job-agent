# CareerKit

**Your Career. Zero Cost.**

Your personal career data stays on your device until you choose to share it with an employer.

CareerKit uses three independent components in the original Job Agent repository. The Vite website lives in `web/`, the unpacked Chromium extension in `extension/`, and the public job collector in `scripts/`. The pre-migration code is recoverable from commit `0da096f` and local branch `backup/pre-careerkit`.

## Run locally

Use Node 24 and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

`npm run build` outputs `dist/`. Set `CAREERKIT_ORIGIN` to an approved public HTTPS origin to generate canonicals and a sitemap. The build noindexes empty country routes and preview aliases.

## Update public job data

Run `npm run jobs:refresh` to rebuild the Remotive and Remote OK snapshot, respecting its request limits. If the environment supplies a proxy, Node 24 can use it with `NODE_USE_ENV_PROXY=1`. Build the site after refreshing. The optional GitHub Actions workflow uses the `CAREERKIT_JOB_REFRESH=enabled` repository variable and restores the last available successful artifact and produces a new short-lived public-data artifact. Apply successful snapshots through the approved static release process. See [JOB_SOURCES.md](JOB_SOURCES.md) and [COST_CONTROL.md](COST_CONTROL.md).

## Install the extension for testing

Open `chrome://extensions` in a compatible desktop Chromium browser, enable Developer mode, and choose **Load unpacked**. Select the `extension/` directory. Configure a contact profile and approve the exact origin of a controlled test form or a permitted employer site. Scan the active tab, review and select fields, then choose **Fill selected fields**. Review any remaining fields on the employer page and submit manually. The extension options page includes a local review queue, approved resume storage for manual attachments, and import for job files exported from CareerKit.

## Checks

`npm test` runs unit and pipeline regression checks. For the browser smoke, run `npx playwright install chromium` or set `CAREERKIT_CHROMIUM` to the executable path of installed Chromium. Then run `npm run build` and `npm run test:browser`. Run the unpacked extension smoke with `npm run test:extension` and Playwright’s full Chromium build. Both browser checks use synthetic data and perform no real applications.

See [PROGRESS.md](PROGRESS.md) and [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) for tested features and remaining release work.
