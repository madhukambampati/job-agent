# AspirantsForYou operating costs

**Target monthly infrastructure spend — US$0.** The existing `job-agent` project serves static files on Cloudflare Workers Static Assets. The recurring constraint is shared build time. More visitors increase static transfers, while the public feed schedule stays fixed. The site has no request handler, account database, cloud inference or remote application runner.

These are planning scenarios as of December 15, 2026. The [repository’s quota review](COST_CONTROL.md) dates to December 13. Account balances, production traffic and actual billing were not measured. Check plan limits, commercial terms, remaining shared capacity and disabled overages before changing the schedule or deploying. No paid fallback is authorized.

## Monthly traffic scenarios

Each row models distinct active users in a month. Figures are **GiB transferred from the static site**, with 1 GiB equal to 1,024 MiB. They are estimates based on local files. AspirantsForYou does not count visitors for this forecast.

| Monthly users | Light search | Active applicant | Heavy worldwide use | Target recurring spend on free tiers |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 0.021 | 0.30 | 1.76 | $0 |
| 1,000 | 0.21 | 2.95 | 17.56 | $0 |
| 10,000 | 2.06 | 29.54 | 175.64 | $0 |
| 100,000 | 20.57 | 295.45 | 1,756.41 | $0 |

- **Light search** assumes one cold Canada visit with the entry script, stylesheet, two SVGs, HTML, manifest, regional search index and first page. This totals 220,910 bytes per user.
- **Active applicant** budgets one download of all site code and styles, including optional PDF tools, plus three Canada searches and one worldwide search. Each search loads its HTML, manifest, index and first three listing pages from a fresh release. One in ten users downloads the extension ZIP. This averages 3.03 MiB per user.
- **Heavy worldwide use** budgets all site code once, 20 worldwide searches with the same three-page allowance, and one extension ZIP per user. This totals 17.99 MiB per user.

Multiply bytes per user by users and divide by 1,073,741,824. The active calculation uses 1,556,384 + 3 × 238,763 + 830,635 + 0.1 × 690,269 bytes. Real use varies with filters, listing length, number of result pages, repeat visits, compression, cache hits, browser updates, multiple devices and releases. The table excludes headers, bots, build traffic, employer pages and extra manifest checks when a tab returns to the foreground or remains visible for 15 minutes. These figures do not establish a traffic ceiling or a service guarantee.

## Measurements and storage

The local site build at 10:27 UTC supplied the application assets. The ten-source local feed replay at 09:43 UTC supplied the job data, release `1ba2cb0a63a4e84d3c5b0c1c`. The replay had 4,352 worldwide postings across 109 pages and 366 Canadian postings across 10 pages. Counts describe this sample only.

| Resource | Transfer bytes |
| --- | ---: |
| Entry JS, CSS, favicon and illustration | 127,021 |
| All site JS, worker files, styles and two SVGs combined | 1,556,384 |
| PDF reader and worker, included above | 515,028 |
| PDF writer and fonts, included above | 714,963 |
| Extension ZIP, already compressed | 690,269 |
| Public manifest | 1,901 |
| Canada search index | 53,411 |
| Worldwide search index | 546,599 |
| Canada HTML, manifest, index and pages 1–3 | 238,763 |
| Worldwide HTML, manifest, index and pages 1–3 | 830,635 |

To reproduce, sum the byte lengths of each file compressed separately with gzip level 6 and zero timestamp. Count the ZIP at its original size. Use the entry files linked by `dist/jobs/canada/index.html`, the contents of `dist/assets`, `flight.svg` and `favicon.svg`. Use `feed/index.json` to resolve regional indexes and page paths. The browser loads detail pages as needed. A visitor does not fetch the entire deployed directory.

The measured application excluding its bundled feed occupied 4.89 MiB. The replay’s current and previous public releases plus manifest occupied 108.65 MiB. Combining these once gives **605 files and 113.54 MiB uncompressed**, or 29.63 MiB after compression. The largest file was the worldwide index at 4.15 MiB. [Build checks](scripts/budget.mjs) cap output at 20,000 files and 25 MiB per file. Provider retention of prior deployments and build caches is separate. Review those limits in the account.

There is no per-user cloud storage allocation. Profiles, tracker events, saved documents and extension data use the applicant’s own browser storage. Device quotas and deletion can interrupt workflows. Backups are user-controlled downloads. Generated PDFs and DOCX files incur no server storage or transfer.

## Fixed work and free quotas

| Component | Planning allowance and response |
| --- | --- |
| [Cloudflare static assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) | Static asset requests are free and unlimited under the reviewed terms. Keep the assets-only [configuration](wrangler.jsonc). No per-visitor Worker execution is budgeted. |
| [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/) | Free allowance of 3,000 build minutes per month, with a 20-minute build timeout. Count failed builds, previews, code releases and other projects against shared capacity. |
| [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | Standard hosted Linux runners are free for public repositories. The [schedule](.github/workflows/job-refresh.yml) requires the existing public repository and default branch. Each check has a two-minute timeout and uploads no artifacts. Separate [CI](.github/workflows/ci.yml) runs on pushes and pull requests with an eight-minute timeout. Monitor repository and cache usage separately. Never change visibility to obtain free minutes. |
| [Public job feeds](JOB_SOURCES.md) | Ten sources, up to 54 upstream requests per eligible collection, 20 seconds per request within a three-minute collection budget. Source cooldowns and page limits reduce actual calls. No paid scraping or API keys. |
| Background work | Local matching, preparation and extension assistance require the applicant’s device and browser. A user action cannot launch an upstream collection. No always-on execution, email delivery service or paid notification service is included. |
| [Optional on-device AI](LOCAL_AI_STRATEGY.md) | AspirantsForYou distributes **0 bytes of model weights**. The optional ranking feature checks for an already available [browser model](https://developer.chrome.com/docs/ai/understand-built-in-model-management). The browser manages its own storage and updates. Standard tools need no model. Recalculate license, hosting and bandwidth costs before distributing any weights. |

The two-hour schedule allows 372 checks in a 31-day month. Eight feed builds from December 29 to 31 took 1.2 to 2.2 minutes each, which would use about 450 to 820 of the 3,000 free minutes. With one build per check, averages of 1, 3 and 8 minutes use 372, 1,116 and 2,976 build minutes respectively. The eight-minute case leaves only 24 minutes for everything else. Duplicate builds would consume additional minutes. Actual checks may be skipped or delayed. The scheduler cannot read remaining account minutes.

Even at 100,000 users, the loose monthly ceiling for scheduled source calls is 372 × 54 = 20,088 before cooldowns. The Open-Apply dataset adds up to 150 byte-range reads per collection, at most every ten hours, or about 11,250 a month. Restoring an existing snapshot reads the manifest and at most 200 worldwide pages, capped at 8,000 jobs. Replaying the measured 109-page set on every scheduled build would add about 1.55 GiB compressed per month, separate from visitor traffic. Build dependencies, additional releases and retries initiated by maintainers are outside this estimate.

## When capacity runs low

1. Compare remaining build minutes with expected checks × observed minutes per build, including duplicates. Reserve room for other projects and emergency releases. Reduce the schedule or pause before crossing the free allowance.
2. Set the repository variable `CAREERKIT_JOB_REFRESH` to `paused` or disable the workflow. Two requests without a newer successful check also block further automatic requests. This failure guard cannot detect account spending.
3. Keep the last successful feed, honor expiry dates and show stale data warnings. Local tools remain usable while static hosting is available. Check source terms, cooldowns, build failures and free capacity before [resuming](DEPLOYMENT.md).

[Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/) apply only if the owner chooses that alternative. Its reviewed 500 free builds per month do not add to Workers Builds capacity. No custom domain, [Chrome Web Store registration](https://developer.chrome.com/docs/webstore/register/) or additional service is included. Any purchase, recurring charge or billable overage requires explicit approval. [Cloudflare terms](https://www.cloudflare.com/terms/) and provider policies can change.
