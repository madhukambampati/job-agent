# Daily counters on Cloudflare Free

No account, new service or subscription is needed. Each participating success, failure, download or support click uses one Pages Function request. Ordinary operations increment one D1 row. Schema verification on cold starts and console queries also consume resources. Actual row usage can vary. Opening a tool produces no reporting request. Static routes are excluded.

The [Pages Functions allowance](https://developers.cloudflare.com/pages/functions/pricing/) shares 100,000 daily requests with other Workers. [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) provides 5 million row reads and 100,000 row writes daily, with 5 GB total storage. Check actual account totals including the separate footer. At two counted actions per participating browser per day, 100, 500, 1,000, 5,000 and 10,000 such browsers would add 200, 1,000, 2,000, 10,000 and 20,000 requests respectively. These are examples, not measured traffic.

The counter caps each tool and event at 20,000 accepted increments per UTC day. Higher counts are truncated. This per-row ceiling does not protect the entire account. Track the Workers and D1 usage graphs. At 80% projected consumption review the [shutdown procedure](ANALYTICS_SETUP.md). Exhaustion can affect the footer, while tools continue to process locally. Never automatically upgrade.

## Historical comparison with the disabled Umami option

**Current cost is $0.** This build emits zero events to Umami. No Umami account or script is used.

The [official pricing table and FAQ](https://umami.is/pricing) list Hobby at $0 for **one website**, with **100,000 events per month** and six months of retention. Each page view, custom event and stored event property consumes one unit. Session data also counts. Hobby collection pauses at the limit until the next month unless someone upgrades. Do not upgrade. Check the plan and terms again before any future release.

## Planning scenarios

These are estimates for 30 days, with the same number of visitors each day. A returning person can contribute on several days. Counts assume every modeled action is eligible and delivered. There are no measured traffic figures in this table.

| Visitors per day | Success only | Success with tool property | Wider mix | Wider mix with tool property |
|---:|---:|---:|---:|---:|
| 100 | 3,000 | 6,000 | 13,800 | 21,600 |
| 500 | 15,000 | 30,000 | 69,000 | **108,000** |
| 1,000 | 30,000 | 60,000 | **138,000** | **216,000** |
| 5,000 | **150,000** | **300,000** | **690,000** | **1,080,000** |
| 10,000 | **300,000** | **600,000** | **1,380,000** | **2,160,000** |

Bold demand exceeds Hobby. The free plan cannot record all of those events. Never model the missing days as zero usage.

- **Success only** assumes one completed operation per visitor per day. The approved path already distinguishes tools. The optional `data.tool` field adds a second unit per operation.
- **Wider mix** assumes two views, one open, one success, 0.1 failures and 0.5 initiated downloads per visitor per day. That is 4.6 base units. Adding a property to each tool event adds 2.6 units, for 7.2 total. Both coffee and share are excluded from these examples.
- To customize, multiply days by daily visitors by the sum of event frequencies. Add one unit per stored property. Each coffee click adds one. A share adds one, or two with the tool property. The implementation sends no session data or identity events. Actual plan usage must be checked in the provider account before interpreting reports.

## Recommendation if a compatible service becomes available

Keep `VITE_UMAMI_EVENTS=tool_success` and `VITE_UMAMI_TOOL_PROPERTY=0` initially. Verify that the export includes the event's URL before relying on a path ranking. The dedicated tool property makes the Events dashboard easier to use if there is budget. Add failures to estimate reliability and opens for reach only when needed. No event-only setup provides a trustworthy count of all site visitors.

At one success per day per visitor the 30-day theoretical limit is 3,333 daily visitors. Set a manual review point at 80,000 monthly units. If projected demand exceeds the allowance, remove optional events first. Use a shorter, disclosed observation period or leave measurement off at higher volumes. Do not attempt to bypass the limit with extra sites or accounts. No automatic upgrades, per-person sampling, or external usage API are implemented.
