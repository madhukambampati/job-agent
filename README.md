# AspirantsForYou

[Jobs](https://job-agent.madhukambampatiqat.workers.dev/) · [Apply](https://job-agent.madhukambampatiqat.workers.dev/apply/) · [Tracker](https://job-agent.madhukambampatiqat.workers.dev/application-tracker/)

**0.6.78** · [Pilot readiness](PILOT_READINESS.md) · [Auto Apply limits](AUTO_APPLY_GAPS.md) · [Offline Auto Apply practice](AUTO_APPLY_SIMULATION.md) · [Sandbox checklist](PILOT_CHECKLIST.md) · [Pilot validation](INTEGRATION_VALIDATION.md) · [Staging and rollback](RELEASE_OPERATIONS.md) · [Mail](MAIL_PROVIDER.md) · [Gmail assessment](GMAIL_SCOPE.md). Public employer delivery and Outlook remain disabled. No production change.

**Find a job worth applying for. Free, with no account.**

Public browsing and document preparation work without an account. Resumes and answers stay local during preparation. The optional private owner service handles applications on Cloudflare only with the owner's permission.

## Local 0.6.38 · Apply and Inbox

A participating employer can return a stored application receipt after a connection loss. **Check receipt** in Tracker looks up the original attempt. Outlook can list headers first so an applicant chooses which messages to read and link. No public employer or mailbox provider has been activated. See the [validation checklist](INTEGRATION_VALIDATION.md) and [applicant guide](USER_GUIDE.md). After a clean local build, run `node scripts/per-job-readiness.mjs` to check grants and generated network policies offline.

## Local work for 0.6.37

[Apply for one job](USER_GUIDE.md) and follow a request from review to the actual recorded outcome. The owner-only Greenhouse and Ashby route still requires private access. Ordinary applicant links remain manual. No public employer is enabled. An [employer-hosted Lever adapter](LEVER_INTAKE.md) is ready for permission and sandbox review.

Tracker Inbox can scan a local .eml folder or files, categorize new messages and suggest application links. The optional [Outlook integration](MAIL_PROVIDER.md) is disabled by default. Local checks use intercepted fixtures. See [test scope](TEST_REPORT.md) and [remaining limits](KNOWN_LIMITATIONS.md).

## Earlier local work for 0.6.36

Tracker includes an [Inbox](USER_GUIDE.md) for messages that you import and link to applications on this device. It has no mailbox connection. An imported message never confirms delivery.

The new [single-application protocol](EMPLOYER_PROTOCOL.md) has **zero live employers**. A controlled test employer accepts one explicitly approved application from the website and returns a receipt. This does not give the website permission to submit to commercial portals. The owner gate stays in place. See [test evidence](TEST_REPORT.md), [limitations](KNOWN_LIMITATIONS.md) and [discovery and cost analysis](DISCOVERY_AND_COSTS.md). Billing remains off.

## Applying in 0.6.35 (production)

- **Applicants** · Save the default resume and answers in Profile. Choose Apply on a direct job. Pick a tailoring mode, review missing facts and check the files. With the paired desktop extension, compatible Greenhouse, Lever and Ashby forms offer reviewed autofill. Pinpoint, Workday, SmartRecruiters and iCIMS require manual completion. Submit on the employer form and confirm the result in Tracker. No sign-in is needed. Review queue saves drafts only.
- **Site owner** · [Owner verification](OWNER_SIGN_IN.md) protects the existing private application history, approved data and free browser allowance. After setup, Apply requests a cloud attempt with the approved original on eligible Greenhouse and Ashby jobs. Only simulations have verified this path. Choose Review before sending for job-specific documents instead. Follow the job status until a receipt appears. An accepted request may still need input.
- **Developers** · The website lives in `web/`, the Chromium extension in `extension/`, public job collection in `scripts/` and the private service in `cloud/`. Local builds default to owner sign-in disabled. See the [user guide](USER_GUIDE.md) for setup, limits and manual alternatives.

Development continues in the original Job Agent repository. The pre-migration code is recoverable from commit `0da096f` and local branch `backup/pre-careerkit`.

**Starting outside AspirantsForYou** · On permitted Greenhouse, Lever or Ashby pages, the desktop extension’s **Apply** reads the visible posting after consent and prepares drafts. After reviewing them, return to the form, choose **Apply**, then **Approve and fill**. Only you click the employer’s Submit button. See the [user guide](USER_GUIDE.md).

## Employer submission access

Version 0.6.6 adds employer-published descriptions and direct transfer of one reviewed draft to the paired Chrome extension. See the [competitor research and pilot recommendation](AUTO_APPLY_RESEARCH.md). The desktop extension supports a limited batch for employers that explicitly authorize its [application protocol](EMPLOYER_PROTOCOL.md). This separate extension protocol has no enabled employers in this release. The website can still prepare documents and the applicant submits on the employer form. Run `npm run test:submission` after a local build to test the controlled integration. See the [pilot checklist](EMPLOYER_PILOT.md) for the permission and validation steps.

## Workspace and release documentation

Use the [Dashboard](https://job-agent.madhukambampatiqat.workers.dev/dashboard/) for local activity, choose [Profile](https://job-agent.madhukambampatiqat.workers.dev/profile/) to manage reusable answers and resumes, or go straight to [Canadian direct employer listings](https://job-agent.madhukambampatiqat.workers.dev/jobs/canada/#direct). In Find Jobs choose **Matches**. In [Autopilot](https://job-agent.madhukambampatiqat.workers.dev/autopilot/) switch between **One job** and **Review queue**. Choose **Save as default** to carry a resume across pages. A direct posting without requirements appears separately for individual review until you supply a supported description. Use the paired ZIP from the same build for **Test autofill** with synthetic data.

See the [user guide](USER_GUIDE.md), [feature matrix](FEATURE_MATRIX.md), [portal matrix](PORTAL_COMPATIBILITY.md), [test report](TEST_REPORT.md), [implementation plan](IMPLEMENTATION_PLAN.md), [operating costs](OPERATING_COSTS.md), [research comparison](AUTO_APPLY_RESEARCH.md) and [deployment guide](DEPLOYMENT.md).

## Run locally

Use Node 24 and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

`npm run build` outputs `dist/`. Canonicals and sitemap entries default to the production Worker URL. Set `CAREERKIT_ORIGIN` only for an approved alternate origin. For unverified technical terms, the report offers up to five fixed [TechVisual](https://techvisual-fresher-roadmaps.techvisual.pages.dev/) lessons or career paths from `web/lib/learning.mjs`. No personal terms are appended. The build noindexes empty country routes and preview aliases.

## Discover and prepare

**Jobs** opens directly on search. Choose a country, keyword, role or posting window. Role filters match titles, and the 24-hour, 3-day, 7-day and 30-day windows use actual posting timestamps. Choose **Any time** to clear both custom and rolling dates and include all active matching listings in the current index. The catalogs include direct employer destinations and attributed job boards. Explicit workplace evidence can also identify hybrid or onsite roles. Search suggestions are optional and preserve filters. See [Job sources](JOB_SOURCES.md) for coverage and delays.

Find Jobs starts with **Direct to employer** where the country or worldwide feed has verified openings. Filter directly by **Greenhouse**, **Ashby**, **Lever** or **Workday**. Choose **All sources** to include job boards again. [Direct jobs in Canada](https://job-agent.madhukambampatiqat.workers.dev/jobs/canada/#direct) opens that filter. Use **Filters → Application site** for a specific portal. Select a portal to include matching direct links even when no description is available. On a board listing, **Show direct jobs instead** preserves your existing search constraints.

When only the employer link is available, select its source link to inspect the posting. You can draft from the role alone. Add its description for a match score and specific tailoring. On desktop Chrome, the optional extension also offers **Import this job** on recognized public postings with explicit permission. With a single saved resume you can choose to draft immediately. Check the summary, score and documents, return to the employer and approve supported fields where permitted. Workday sign-in and completion stay manual. Extension-only reviews are local to that extension. Use the website approval and handoff for a paired Tracker record.

**Clear filters** keeps the search and country. **Reset** clears the search and returns to the route’s default country. Explore lists related QA titles separately and keeps the employment type, dates and other constraints. Explicit contracts and mixed offers are excluded from Full-time. Hourly pay alone does not establish contract status.

Choose **Apply** on a direct listing, **Prepare application** on a board listing or paste a job description under **Apply**. Some sources require their own link and may ask for an account or a verification step. If the board blocks you, copy the title and company to find the role on the employer’s careers page. Confirm it is the same opening before sharing your documents. Open My resume to manage local versions, or import a PDF, DOCX or TXT resume while applying. A single saved version or the session original is reused locally. Review the estimated score, requirements and supporting quotes. The [scoring rules](SCORING_METHODOLOGY.md) treat required experience and credentials separately from skill mentions. Compare the draft with the original and preview the single-column documents. Standard drafting selects relevant examples from the resume, repairs likely wrapped lines and prioritizes work within each role. Where at least two examples qualify, [optional on-device AI](LOCAL_AI_STRATEGY.md) can select examples on compatible devices. The review shows up to five changes first. Expand the remaining changes or a source group and click a line number to inspect the original text. Give anonymously named imports a recognizable label in My resume. Classic, Modern and Compact support local PDF and DOCX downloads. Use the optional Answer bank for contact details, skill years and exact screening answers. Include reviewed answers explicitly for each handoff. Never upload the private JSON to an employer.

**After preparing both documents**, choose **Review first**, confirm accuracy and download the files. Check the destination. A link to an employer may open a blank form. A supported form can offer **Open form with extension** on desktop. Confirm the selected fields and attachments, check any missing answers and submit on the employer’s own page. Review the [portal matrix](PORTAL_COMPATIBILITY.md) before using assistance. The public site has no enabled employer intake for automatic delivery.

**External listing — no direct apply** means the source link is for attribution. Choose **Save reviewed pack** to keep drafts locally or **Show direct jobs instead** to retain the current search on direct postings. External listings cannot enter Autopilot. For a direct link without text, load or paste that job’s description, then choose **Use this description in Autopilot** to keep it in the current tab for up to 24 hours.

To use a role from another site, open the employer links beneath the Jobs search bar or bring your own posting to Apply → One job. Paste the job title, employer, description and public URL. A missing URL can also be added when reviewing the drafts. Never paste a private session or sign-in link.

**Tracker** lets you add an application from Jobs or Apply, or record one yourself. **Track application** records the score and resume name. The reviewed handoff also saves the reviewed documents, selected answers, template and source version locally. Keep the public posting link during extension import so returned receipts can match the record. An unscored early-stage record can be updated with **Save match to Tracker** if its job and version still match. Tracking never marks a job as submitted. Use Edit to change its status and Backup and import to move records between browsers.

**Privacy & data** in the footer exports local site data, including contact details and reviewed documents, and lets you clear the browser copy. Keep downloaded files private. The extension uses its own storage.

## Review queue

Choose **Review queue** on Jobs to transfer the current filters locally, or open [Apply → Review queue](https://job-agent.madhukambampatiqat.workers.dev/apply/#auto). Select a resume, set a minimum estimated match and choose up to ten drafts. Open **Why this match?** to compare source text with resume evidence. Review each draft before exporting, sharing with the extension or opening and tracking the posting.

The browser prepares applications and the optional extension fills approved fields. Some sources require an intermediate board page. Follow its application link and submit on the employer site. Record the result yourself or import confirmed or unverified outcomes into Tracker. Hourly queue checks are optional. They require a visible queue and run within a selected time window. The initial limits are 70% estimated match and five tracked openings a day. An interview pauses the queue by default. A closed browser cannot apply.

See [product research](AUTO_APPLY_RESEARCH.md), [queue behavior](AUTOPILOT_ARCHITECTURE.md) and [extension setup](AUTOFILL_ARCHITECTURE.md).

## Update public job data

Run `npm run jobs:refresh` respecting source limits. Build the site again after refreshing. The scheduled Worker build adds the two site-only boards and four licensed sources of direct links. The repository snapshot has the four original general feeds. Never commit these build outputs. Git-connected Cloudflare Workers Static Assets and Pages builds use `npm run pages:build`. See [Deployment](DEPLOYMENT.md) for the production schedule, pause controls and limits. In proxy environments Node 24 supports `NODE_USE_ENV_PROXY=1`.

## Install the extension

Use the ZIP on [Help](https://job-agent.madhukambampatiqat.workers.dev/help/#extension) for the live site. For local pairing run `npm run build` and extract `dist/aspirantsforyou-extension.zip`. The raw extension source folder lacks the packaged Jobs and Autopilot registration. In desktop Chrome open `chrome://extensions`, enable Developer mode, and choose Load unpacked. Select the directory containing manifest.json. Follow [Autofill instructions](AUTOFILL_ARCHITECTURE.md) to authorize an employer origin, optionally prepare documents from highlighted job text, review selected fields and fill a compatible form. Only the applicant submits through the employer's site.

## Checks

`npm test` runs unit and pipeline regression checks. For the browser smoke, run `npx playwright install chromium` or set `CAREERKIT_CHROMIUM` to the executable path of installed Chromium. Then run `npm run build` and `npm run test:browser`. Run the unpacked extension smoke with `npm run test:extension` and Playwright’s full Chromium build. Both browser checks use synthetic data and perform no real applications.

See [PROGRESS.md](PROGRESS.md) and [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) for tested features and remaining release work.

## Direct local handoff

The default local ZIP pairs with the loopback site at `http://127.0.0.1:4173`. After the build run `python3 scripts/local-preview.py --port 4173` and use that exact origin. For an eligible direct job, start in Jobs with your resume. If needed, use Get job and approve Read job & return to AspirantsForYou from the public posting. Check the drafts and any contact suggestions. Use **Open form with extension** and approve the selected fields in the employer tab. After submitting, reopen the toolbar. If offered, use **Review result in Apply** and check the evidence before updating Tracker. You submit the form. For the older manual transfer, select a job, approve both drafts, then expand **Desktop extension** and choose **Share with extension**. Open the extension on that same tab within a minute, select **Import from AspirantsForYou** and verify the role and documents before **Confirm application**. For a paired return, keep the public posting link and use the Apply button at the bottom of the review. After reviewing the portal outcome, open Tracker and send the selected receipt from the extension. Confirm the update on the website. No contact details, documents or screening answers are returned through this shortcut. The production Worker and its downloadable ZIP use the same verified public origin. For another hosted pair, build both together with the approved HTTPS `CAREERKIT_ORIGIN` and reinstall the matching unpacked ZIP. A different origin can still use reviewed JSON import.

`npm run test:paired` extracts a fresh copy of the built local ZIP, opens the actual website on loopback, and verifies two separate approvals with synthetic data. Leave port 4173 free during the tests.
