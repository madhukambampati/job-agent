# CareerKit

[Jobs](https://job-agent.madhukambampatiqat.workers.dev/) · [Apply](https://job-agent.madhukambampatiqat.workers.dev/apply/) · [Tracker](https://job-agent.madhukambampatiqat.workers.dev/application-tracker/)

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

## Discover and prepare

**Jobs** opens directly on search. Choose a country, keyword, role or posting window. Role filters match titles, and the 24-hour, 3-day, 7-day and 30-day windows use actual posting timestamps. Choose **Any time** to clear both custom and rolling dates and include all active matching listings in the current index. The integrated catalogs cover remote jobs. See [Job sources](JOB_SOURCES.md) for coverage and delays.

**Apply** starts from any listing or a pasted job description. Open My resume to manage local versions, or import a PDF, DOCX or TXT resume while applying. A single saved version or the session original is reused locally. Check the description and review the editable resume and letter. Approving the drafts enables DOCX downloads and the JSON handoff. Never upload the private JSON to an employer.

**Tracker** lets you add an application from Jobs or Apply, or record one yourself. Tracking never marks a job as submitted. Use Edit to change its status and Backup and import to move records between browsers.

**Privacy & data** in the footer exports local site data, including older profiles, and lets you clear the browser copy. Keep downloaded files private. The extension uses its own storage.

## Auto Apply

Choose **Auto Apply** on Jobs to transfer the current filters locally, or open [Apply → Auto Apply](https://job-agent.madhukambampatiqat.workers.dev/apply/#auto). Select a resume, set a minimum estimated match and choose up to ten drafts. Open **Why this match?** to compare source text with resume evidence. Review each draft before exporting, sharing with the extension or opening and tracking the posting.

The browser prepares applications and the optional extension fills approved fields. Submit on the employer site. Record the result yourself or import confirmed or unverified outcomes into Tracker. An open tab checks for newly published job files while visible. A closed browser cannot apply.

See [product research](AUTO_APPLY_RESEARCH.md), [queue behavior](AUTOPILOT_ARCHITECTURE.md) and [extension setup](AUTOFILL_ARCHITECTURE.md).

## Update public job data

Run `npm run jobs:refresh` respecting source limits. Build the site again after refreshing. The repository snapshot excludes the two additional sources licensed for first-party display. Only the scheduled Worker build adds the Canadian Himalayas testing catalog and Remote First Jobs QA listings to the site. Never commit these build outputs. Git-connected Cloudflare Workers Static Assets and Pages builds use `npm run pages:build`. See [Deployment](DEPLOYMENT.md) for the production schedule, pause controls and limits. In proxy environments Node 24 supports `NODE_USE_ENV_PROXY=1`.

## Install the extension

The optional download is under Apply → Desktop autofill. Run `npm run build:extension` before loading the local `extension/` folder. Or extract `dist/careerkit-extension.zip`. In desktop Chrome open `chrome://extensions`, enable Developer mode, and choose Load unpacked. Select the directory containing manifest.json. Follow [Autofill instructions](AUTOFILL_ARCHITECTURE.md) to authorize an employer origin, optionally prepare documents from highlighted job text, review selected fields and fill a compatible form. Only the applicant submits through the employer's site.

## Checks

`npm test` runs unit and pipeline regression checks. For the browser smoke, run `npx playwright install chromium` or set `CAREERKIT_CHROMIUM` to the executable path of installed Chromium. Then run `npm run build` and `npm run test:browser`. Run the unpacked extension smoke with `npm run test:extension` and Playwright’s full Chromium build. Both browser checks use synthetic data and perform no real applications.

See [PROGRESS.md](PROGRESS.md) and [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) for tested features and remaining release work.

## Direct local handoff

The default local ZIP pairs with the loopback site at `http://127.0.0.1:4173`. After the build run `python3 scripts/local-preview.py --port 4173` and use that exact origin. Select a job, approve both drafts, then choose **Share with extension**. Open the extension on that same tab within a minute, select **Import from CareerKit** and verify the role and documents before **Confirm application**. The popup never sends saved extension information back to the site. The production Worker and its downloadable ZIP use the same verified public origin. For another hosted pair, build both together with the approved HTTPS `CAREERKIT_ORIGIN` and reinstall the matching unpacked ZIP. A different origin can still use reviewed JSON import.

`npm run test:paired` extracts a fresh copy of the built local ZIP, opens the actual website on loopback, and verifies two separate approvals with synthetic data. Leave port 4173 free during the tests.
