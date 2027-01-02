# AspirantsForYou · Discovery and high-volume cost review

## January 2, 2027 · Hiring-team pilot planning

The [Monid catalog](https://monid.ai/tools/crustdata) lists $0.009 per returned person as the starting price. Filtering on experience adds $0.03 per row and returning experience adds $0.03 per row. At those rates three results would cost about **$0.207** before other charges. This is a planning estimate, with no live quote or invoice. The proposed lookup does not enrich email addresses or phone numbers. The test budget is zero. Check the live provider schema and costs separately before any billable trial.

The [person search reference](https://docs.crustdata.com/person-docs/search/reference.md) distinguishes the domain filter from the returned website. Verify both title and employer on a single current employment record. Neither an employer match nor a job title proves responsibility for a particular vacancy. The [Monid guide](https://monid.ai/solutions/ai-job-search) also uses Apollo. Masked names and [integration rights](https://www.apollo.io/terms/api) need separate evaluation. Never guess a masked identity.

[Terms](https://monid.ai/legal/terms) and [privacy](https://monid.ai/legal/privacy) require review of permitted use, third-party data rights and retention before real operation. Never use a lookup for candidate eligibility decisions, automated outreach or resale. The public experience uses only local files the user has a right to process. No Monid account, execution, charge or person search was used to validate this work.

December 30, 2026 · Planning only · USD before tax

**Keep the free applicant experience and leave billing off.** Crustdata can find opportunities and people. The 13 tools Monid lists for it include no application delivery, employer account creation, mailbox access or submission receipts. No provider credentials were created, no billable tools were called, no application or email was sent and no limits were changed during this review.

## What Monid offers

The [Monid catalog](https://monid.ai/tools/crustdata) and its [full public price list](https://monid.ai/tools/crustdata.md) describe these 13 tools. The tier details below come from the catalog page's published rate data. Rates apply per returned result unless indicated. A search can return many billable rows. These are published prices, not an invoice or a live execution test.

| Crustdata path on Monid | What it provides | Listed charge |
| --- | --- | --- |
| `/job/search` | Find openings by role, employer, location or technology | $0.009 per job |
| `/job/search/autocomplete` | Suggest valid job filter values | Free |
| `/person/search` | Find people by filters or description | From $0.009 per person |
| `/person/search/autocomplete` | Suggest valid people filter values | Free |
| `/person/identify` | Resolve a public profile to an identity | $0.30 |
| `/person/enrich` | Retrieve a fuller person record | From $0.30 |
| `/person/contact/enrich` | Look up contact details | $0.30 per business email found, $0.60 per personal email or phone found, $0.15 extra for requested business email verification |
| `/company/search` | Find companies by filters or description | From $0.009 per company |
| `/company/search/autocomplete` | Suggest valid company filter values | Free |
| `/company/identify` | Resolve a company name, domain or profile | $0.06 |
| `/company/enrich` | Retrieve company records | $0.60 |
| `/web/search/live` | Web, news, scholarly or social search | $0.30 per started block of 10 results |
| `/web/enrich/live` | Fetch public page HTML and title | $0.30 per returned page |

- People searches add $0.03 each for experience, education or skills and $0.06 each for certifications, honors, professional network or research profiles. GitHub profile fields add $0.24 without repositories or $0.75 with repositories. Each group can be billed once per row for filtering and again for returning it. For instance, 100 people with skills both filtered and returned cost $6.90 at these rates.
- Person enrichment adds $0.30 each for work email or GitHub profile and $0.60 each for personal email, phone or research profile found. Company search adds $0.03 for taxonomy and $0.06 for each applicable premium group. Filtering and returning can both count. Technographic filtering adds $0.30 per company.
- The catalog says discovery and inspection of tool definitions are free. Promotional credits are temporary. Before considering any execution, recheck the exact pricing tier, chargeable fields, failed or partial matches and count-only queries. [Crustdata's direct pricing](https://docs.crustdata.com/general/pricing) uses credits and plan-dependent fields. Use the actual contracted channel's rate.
- [Monid's job-search walkthrough](https://monid.ai/solutions/ai-job-search) describes a different combination of services. Its example uses Apollo for recruiter search, lists $0.026 for a work email lookup, $0.001 per outgoing email and a separate $1 monthly renewing agent inbox. Its FAQ says the user still submits the application. Those figures do not price Crustdata or prove a connection to an applicant's existing mailbox. No such inbox was provisioned.

## Permissions and privacy

[Monid terms](https://monid.ai/legal/terms), sections 2–7, allow product integration subject to the provider's rights and end-user restrictions. They prohibit standalone resale, substitute services, spam, unauthorized access and using results as a factor in individual employment eligibility decisions. Sensitive personal inputs require Monid's written agreement. Provider terms govern retention and removal. Monid can change charges at the time of a call. Its [privacy notice](https://monid.ai/legal/privacy), sections 5, 6 and 10, describes forwarding inputs, US hosting, run history while an account is open and deletion within 30 days of a verified request. Account closure alone does not delete inputs and results.

[Crustdata's public website terms](https://crustdata.com/terms) address website materials. They do not establish the rights for a commercial, cached, publicly downloadable job feed. Before any integration obtain explicit coverage for the intended display, storage, redistribution, attribution, refresh, deletion, countries and personal-data handling. Confirm that any proposed applicant recommendations comply with the employment restriction. Leave Crustdata out of eligibility screening and automatic application decisions.

No applicant search, resume, answers, profile, inbox text or contact list should go to these services. Never embed a purchased credential in public JavaScript, a feed or the extension. If approved later, evaluate limited discovery of public vacancies separately from employer authorization and email handling. A returned link cannot authorize filling or submitting. An email address cannot establish permission to contact someone. Match an inbox message to the correct application and show its source. An imported message's category alone cannot prove delivery.

## Capacity today

- [Browser Run pricing](https://developers.cloudflare.com/browser-run/pricing/) and [limits](https://developers.cloudflare.com/browser-run/limits/) give Workers Free **600 browser seconds per day for the account**, shared across uses. Browser Sessions allow three concurrent browsers and one new instance every 20 seconds. Ten minutes permits at most 20, 10 or 5 attempts at 30, 60 or 120 total seconds each, assuming no other usage. The durations are examples. None establishes throughput or a successful submission rate.
- The private [owner queue](cloud/worker.mjs) uses one named Durable Object, 21-second spacing, a 25-entry queue and a rolling 24-hour guard of 25 recent attempts plus active entries combined. [Scheduled rules](cloud/match.mjs) allow at most eight per day and the scheduler limits each company to two per week. An unlimited multi-user service would need separate authorization, secure user isolation, consent, quotas and abuse controls. Neither proposed daily threshold is available today.
- [Workers](https://developers.cloudflare.com/workers/platform/pricing/) includes unlimited free static asset requests and on Free allows 100,000 dynamic requests per day with 10 ms CPU per invocation. [SQLite Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) on Free have 100,000 requests and 13,000 GB-s per day, five million rows read and 100,000 written per day, plus 5 GB total storage. Other projects may consume these allowances. Limits can stop service. Keep local tools working and pause cloud attempts if capacity runs out.
- No actual owner usage, account headroom, real portal latency or bill was measured. Measure total browser lifetime across prepare, send, questions, abandoned sessions and failures in permitted sandboxes. A single script's elapsed time may undercount session cost. Avoid logging applicant data. Budget using attempts and browser time, and count confirmed applications separately.

## What a future $10 option would have to cover

This scenario assumes **one hypothetical user** active every day for 30 days on an otherwise unused Workers Paid account. It has a $5 monthly minimum, 10 included browser hours and then $0.09/hour. Browser Run rounds monthly hours to the nearest hour with halves up. The table assumes no extra concurrency charge or compute/storage overages. Browser Sessions include 10 browsers measured by the monthly average of daily peaks, then $2 per additional browser. No upgrade is approved.

| Attempts/day | Attempts in 30 days | 30 seconds each | 60 seconds each | 120 seconds each |
| --- | ---: | ---: | ---: | ---: |
| 50 | 1,500 | $5.27 | $6.35 | $8.60 |
| 100 | 3,000 | $6.35 | $8.60 | $13.10 |

Each table cell is $5 plus $0.09 times the billed monthly browser hours above ten. Divide monthly attempts times seconds per attempt by 3,600 and round once for the whole account. At 60 seconds, marginal browser time beyond the allowance costs $0.0015 per attempt. For 10 such users making 100 attempts/day each on one hypothetical shared plan, 500 hours would cost $49.10 including the plan floor, subject to the same exclusions. The $5 floor and included hours are shared once. Workers Paid includes 10 million monthly requests and 30 million CPU milliseconds. Durable Objects has separate request, duration and storage allowances. Support, payment fees, fraud, taxes, monitoring, email, models, acquisition of job data and provider compliance costs are excluded.

Crustdata job search alone would add **$13.50 or $27.00** for 1,500 or 3,000 billable job results in a month. This assumes exactly one paid result per attempt. Most searches return more rows than the user selects. Even 100 basic people results plus 25 business emails found would add $8.40. Selling unlimited high-volume processing for $10/month could lose money before support costs.

### Options for an owner decision

1. **Keep the service free now.** Continue local matching, documents, manual fallback, Tracker and local message management. Retain the private service's existing limits. A later sponsor could fund a bounded pool without accessing applicant information.
2. **Consider a capped monthly allowance later.** If $10 is monthly, define a fixed number of browser minutes with a hard stop, public cost disclosure and no automatic overages. Keep expensive discovery and hosted mail outside the allowance. Do not promise 50 or 100 deliveries per day.
3. **Consider a one-time, nonrenewing pass instead.** Decide its duration and shared capacity before selling it. Preserve free local functionality when the pool runs out. Never bill someone on the basis of an unverified submission or a duplicate.

An owner decision is still needed on currency, billing period, what counts, whether the threshold is 50 or 100 per day, whether it is a rolling window, refunds, consent, provider rights and spending limits. No threshold, pricing screen, payment flow or high-volume sending was added.
