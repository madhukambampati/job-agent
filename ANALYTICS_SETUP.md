# Toolkit daily usage counts

Toolkit uses the existing Cloudflare Pages project and its existing D1 binding. Umami is disabled. The only reporting surface is the private D1 console. Read [privacy and limitations](ANALYTICS_PRIVACY.md), [coverage](ANALYTICS_COVERAGE.md) and [costs](ANALYTICS_COST_ESTIMATE.md).

## View the most-used tools

1. Open Cloudflare → Storage & databases → D1 → `toolkit-ondevice-visitors` → Console. Access requires the site's authorized Cloudflare account. No public reporting API exists.
2. Paste the following read-only query and choose Execute. It includes today and the preceding 29 UTC dates. For a seven-day window change `-29 days` to `-6 days`. For a calendar month use `date('now','start of month')`.

```sql
SELECT tool,
       sum(CASE WHEN event='success' THEN n ELSE 0 END) AS successes,
       sum(CASE WHEN event='failure' THEN n ELSE 0 END) AS failures,
       sum(CASE WHEN event='download' THEN n ELSE 0 END) AS downloads
FROM tool_usage_daily
WHERE day >= date('now','-29 days') AND tool <> ''
GROUP BY tool
HAVING sum(CASE WHEN event='success' THEN n ELSE 0 END) > 0
ORDER BY successes DESC, tool
LIMIT 10;
```

3. For least-used tools remove HAVING and LIMIT, order ascending and compare the exported results with [the allowlist](usage/ids.js) by exact ID. An absent measured ID means no *observed* results, including possible opt-outs or offline operation. Unsupported operations are unknown. See the matrix before interpreting failure rates. Shortcuts are separate IDs.
4. For trends and support clicks, run this second query. For one tool add an exact tool filter before GROUP BY. Coffee counts have an empty tool ID. Compare equal, complete intervals using the same measurement policy.

```sql
SELECT day, event, sum(n) AS total
FROM tool_usage_daily
WHERE day >= date('now','-29 days')
GROUP BY day,event ORDER BY day DESC,event;
```

These are counts of operations among participating browsers. A person can complete multiple operations. Downloads reflect initiation. A support click is not proof of a donation. Successes divided by successes plus failures describe only the instrumented outcomes, when both are supported and their sum is positive. No page views, opens, time-on-tool, referrals, IP-derived locations, or unique visitors are recorded here. Keep the independent [footer counter](docs/platform/VISITORS.md) separate.

## Deployment controls

- In Cloudflare Workers & Pages → toolkit-ondevice → Settings → Variables and Secrets, use only the Production environment. Preserve the existing VISITORS D1 binding and the footer variables. Set VITE_TOOL_USAGE=1 for the client build and TOOL_USAGE=1 for the function. Both values are public switches, never credentials. Keep Preview unset. Do not set any Umami variables or add a script.
- Redeploy through the approved production branch. The Pages function accepts only the exact production origin and path. The static Workers build has no D1 binding. The [route file](apps/web/public/_routes.json) restricts function invocation to the two APIs. No third-party connection, CSP change or new database is required.
- Create the schema below once in the existing database. The first valid operation also checks it idempotently. Do not change the visitor tables.

```sql
CREATE TABLE IF NOT EXISTS tool_usage_daily (
  day TEXT NOT NULL, tool TEXT NOT NULL, event TEXT NOT NULL, n INTEGER NOT NULL,
  PRIMARY KEY (day, tool, event)
) WITHOUT ROWID;
```

- To stop writes set TOOL_USAGE=0, disable VITE_TOOL_USAGE, redeploy and verify the endpoint returns 404. Cached clients cannot write once the new function is serving. Variable changes alone may not change an existing deployment. For an individual browser uncheck sharing in Settings. Do not delete totals as part of a rollback.
- When tools change, regenerate the allowlist with `node scripts/tool-usage-ids.mjs --write`. The root tests check for drift against the public registry. Never reuse a site ID, table, binding or consent decision across products.

## Verification

Use the repository's Node, pnpm and Playwright browsers. Run the following in the repository root.

```sh
pnpm lint
pnpm typecheck
pnpm test
VITE_SITE_URL=https://toolkit-ondevice.pages.dev VITE_BRAND_NAME=Toolkit VITE_VISITORS=1 VITE_TOOL_USAGE=1 pnpm build
pnpm --filter @platform/web budget
node tests/privacy/build.mjs
cd tests/e2e
TOOLKIT_BROWSER_CHANNEL=chrome pnpm exec playwright test -c privacy.config.ts --workers=2
```

The normal build runs on loopback 4388. The disposable build uses port 4387 for the legacy event contract with a dummy site and strictly local transport. The D1 tests proxy local static GETs from port 4389 and handle actual POST headers, bodies and handler calls in memory. SQLite tests verify the queries. Never publish test-results. No test fixture flags are present in the production bundle.

Verify the first-visit question on the home page and a direct tool link. No choice is required to use the tool. Check that **No thanks** hides it across tabs and reloads, leaves the footer choice alone and keeps Settings unchecked. In another new browser select **Allow counts** and verify Settings reflects that decision. Neither a visit nor a result produced before consent should reach /api/tool-usage. A browser privacy signal or a broader opt-out must suppress the offer. With opt-in, use a real tool and check for a single same-origin 204 with only the approved JSON. Check the aggregate row in the private console. Uncheck the box and verify no further sends. Automation stays off by default so production regression tests cannot inflate totals.
