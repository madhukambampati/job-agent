# Cost control

CareerKit deploys as static assets. Cloudflare Pages documents free unlimited static requests, a 25 MiB asset limit and a 20,000-file free-plan project limit. See its current build and project quotas before choosing a production account. Use no Pages Functions, paid resources or domain purchases.

The installed GitHub connector reported the original repository as public during this migration. GitHub documents standard hosted runners as free for public repositories. For private GitHub Free accounts, check the owner account's remaining shared Linux minutes, cache and artifact storage before enabling collection. A daily job capped at four minutes budgets at most about 124 runner minutes in a 31-day month, apart from CI and other workloads. The owner must ensure billable overages are disabled. Keep collection paused if limits or permission are uncertain.

The scheduled workflow is opt-in and weighs one request per run, a 20-second request deadline, a response and record cap, zero retries and a two-day artifact retention. A failed refresh retains the last approved dataset. The site warns when its snapshot exceeds 72 hours. Use only an approved release channel for artifact promotion. The unpacked extension needs no store registration. Chrome Web Store distribution requires separate owner approval.

[Pages limits](https://developers.cloudflare.com/pages/platform/limits/) · [Pages pricing](https://developers.cloudflare.com/pages/functions/pricing/) · [Actions billing and included usage](https://docs.github.com/en/billing/concepts/product-billing/github-actions) · [Chrome Web Store registration](https://developer.chrome.com/docs/webstore/register/)
