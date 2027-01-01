# Footer visitor estimates

The new counter is disabled by default. Only the exact production origin can return data. There is no example count in the application, and the existing “Free for everyone” label remains unchanged.

## What gets counted

The footer also honors Settings → Opt out of analytics and visitor counting, Global Privacy Control and Do Not Track. The card can still make a totals-only request. The choice never starts product analytics. See the [privacy review](../../ANALYTICS_PRIVACY.md).

Visible pages request the totals from `/api/visitors` on the same origin every two minutes. Near the footer they refresh every 30 seconds. Countable visits start immediately. When the browser can observe the footer, the first totals-only request waits until the footer has been near the viewport for 350 continuous milliseconds. When a visit starts on the short static 404 fallback, the footer appears immediately, so a read-only request waits at least two seconds from mount. Away from the footer, the first read waits two seconds from mount and at least one second after the most recent input or pointer press. This initial wait is capped at six seconds on a visible, online page. Only the event time is used in memory. Scrolling briefly past the counter to download a file no longer triggers an immediate read. A forced navigation can still interrupt an in-flight request. The next document fetches its own totals. Requests have no body, cookies, query string or referrer. Only one request per two minutes in a tab can update its activity. Global Privacy Control, Do Not Track, known automated clients and browser automation are read-only. Background tabs pause. No identifier goes in browser storage. Offline or invalid responses hide the card.

The function uses a keyed 32-bit slot derived from the Cloudflare connection address. D1 stores the slot and its last activity time, an index, and a count. These are pseudonymous records. Shared networks, changing addresses, automated traffic and slot collisions can affect the estimate. Hosting logs and database recovery policies are separate. This is not a count of identified people or a verified advertising audience.

A live visit is less than five minutes old. Monthly activity is less than 30 days old, starting when collection begins. Each request removes up to 256 expired records. If more remain after cleanup, no figures are returned until the backlog clears. When retiring this feature, clear the database as well as the deployment settings. Never replace unavailable data with made-up figures.

## Activation and rollback

1. The owner approved production measurement on Cloudflare Free on 19 December 2026 (D-147). Check the account plan and available free allowances. Cloudflare Pages Function invocations share the Workers quota. Keep tools static and restrict Pages Functions to the visitor route and the separately approved aggregate endpoint (D-193).
2. From the repository root, use the Pages project whose build output is `apps/web/dist`. Verify the generated functions routes include only `/api/visitors` and `/api/tool-usage`. Avoid adding a Pages output setting to the existing separate Workers configuration.
3. Create a dedicated D1 database and execute `scripts/visitor-schema.sql` once. Bind it to the production Pages environment as `VISITORS`. Provide at least 32 random bytes as the separate runtime secret `VISITOR_KEY`. Never expose that key via a Vite build variable. No production bindings on previews.
4. Set `VITE_VISITORS=1` for both the production Pages build and the runtime environment. Rebuild the site. With either switch missing, the app or function stays disabled.
5. Test the counters and privacy link, reload deduplication, no-store response, Global Privacy Control, offline behaviour and public preview isolation. Run `node --test scripts/visitors.test.mjs` for the SQLite tests. Confirm no new browser storage or cross-origin requests. The full hosted build still needs CI and a production smoke test.
6. To disable, remove the flag and redeploy. Before changing the secret, clear the presence rows using the schema triggers to avoid counting the same networks twice. A change of secret loses continuity.

## Cloudflare references

- [Pages Functions routing](https://developers.cloudflare.com/pages/functions/routing/)
- [D1 bindings](https://developers.cloudflare.com/pages/functions/bindings/)
- [Pages Functions quotas](https://developers.cloudflare.com/pages/functions/pricing/)
- [D1 usage and limits](https://developers.cloudflare.com/d1/platform/pricing/)
- [D1 atomic batches](https://developers.cloudflare.com/d1/worker-api/d1-database/)
