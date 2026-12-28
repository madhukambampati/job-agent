/** Specs for the fourth batch of tools (engine/money2.ts and engine/more3.ts). Merged into SPECS by specs.ts. */
import * as M from "./engine/money2";
import * as E from "./engine/more3";
import type { Opt, Spec, Values } from "./specs";

const n = (v: unknown) => Number(v), s = (v: unknown) => String(v), cash = M.cash;
const pct = (x: number) => `${M.trim(x, 2)}%`;
const num = (key: string, label: string, value: number, max = 1e10, step: number | undefined = 0.01, min = 0): Opt => ({ key, label, type: "number", default: value, min, max, ...(step ? { step } : {}) });
const whole = (key: string, label: string, value: number, max: number, min = 0): Opt => ({ key, label, type: "number", default: value, min, max });
const pick = (key: string, label: string, choices: [string, string][]): Opt => ({ key, label, type: "select", choices, default: choices[0]![0] });
const calc = (options: Opt[], run: (o: Values) => ReturnType<Spec["run"]>): Spec => ({ input: "none", options, run: (_, o) => run(o) });
const ESTIMATE = "An estimate from the numbers you typed. Tax is not included. Check the final figure with the bank or post office.";

export const MORE_SPECS_3: Record<string, Spec> = {
  "fd-calculator": calc([num("p", "Deposit amount", 100000), num("r", "Interest rate (% a year)", 7, 50), whole("y", "Years", 5, 50), whole("m", "Extra months", 0, 11), whole("d", "Extra days", 0, 30),
    pick("by", "Interest is added", [["4", "Every 3 months (most Indian banks)"], ["12", "Every month"], ["2", "Every 6 months"], ["1", "Every year"], ["0", "Not added: paid out to you"]])], o => {
    const r = M.fixedDeposit(n(o.p), n(o.r), n(o.y) + n(o.m) / 12 + n(o.d) / 365, n(o.by));
    return { rows: [[n(o.by) ? "Maturity amount" : "Deposit plus interest paid", cash(r.maturity)], ["Interest earned", cash(r.interest)], ["Effective yearly rate", pct(r.yield)]], note: ESTIMATE };
  }),
  "rd-calculator": calc([num("p", "Monthly deposit", 5000), num("r", "Interest rate (% a year)", 6.5, 50), whole("m", "Number of months", 60, 480, 1)], o => {
    const r = M.recurringDeposit(n(o.p), n(o.r), n(o.m));
    return { rows: [["Maturity amount", cash(r.maturity)], ["Total deposited", cash(r.deposited)], ["Interest earned", cash(r.interest)]], note: `Interest compounds every 3 months, as Indian banks do for recurring deposits. ${ESTIMATE}` };
  }),
  "ppf-calculator": calc([num("p", "Deposit each year", 150000, 1e7), num("r", "Interest rate (% a year)", 7.1, 20), whole("y", "Years", 15, 50, 1), pick("by", "You deposit", [["year", "Once a year, by 5 April"], ["month", "Every month, by the 5th"]])], o => {
    const t = M.ppf(n(o.p), n(o.r), n(o.y), o.by === "month"), last = t.at(-1)!, paid = n(o.p) * t.length;
    return { rows: [["Balance at the end", cash(last.balance)], ["Total deposited", cash(paid)], ["Interest earned", cash(last.balance - paid)]], table: { head: ["Year", "Deposit", "Interest", "Balance"], rows: t.map(x => [s(x.year), cash(x.deposit), cash(x.interest), cash(x.balance)]) },
      note: `${n(o.p) > 150000 ? "This is more than ₹1,50,000 a year, the PPF limit when this page was written. Deposits over the limit earn no interest, so the real balance would be lower. " : ""}The government sets the PPF rate every quarter and limits how much you may deposit in a year. Check today's rate and limit and type them here. PPF runs for 15 years, then in blocks of 5. ${ESTIMATE}` };
  }),
  "sip-calculator": calc([num("p", "Monthly investment", 5000), num("r", "Expected return (% a year)", 12, 50), whole("y", "Years", 10, 60, 1), num("up", "Raise the amount each year by (%)", 0, 100), num("l", "Starting lump sum", 0)], o => {
    const r = M.sip(n(o.p), n(o.r), n(o.y), n(o.up), n(o.l));
    return { rows: [["Value at the end", cash(r.value)], ["Total invested", cash(r.paid)], ["Gain", cash(r.gain)]], table: { head: ["Year", "Invested", "Value"], rows: r.rows.map(x => [s(x.year), cash(x.paid), cash(x.value)]) },
      note: "Market returns go up and down and can be negative. This shows what a steady return would give. It is not a promise or advice." };
  }),
  "gold-price-calculator": calc([num("w", "Weight", 10, 1e6, 0.001), pick("u", "Weight unit", [["g", "Grams"], ["ten", "Tulam of 10 g"], ["tola", "Tola (11.664 g)"], ["pavan", "Pavan or sovereign (8 g)"], ["oz", "Troy ounce (31.103 g)"]]),
    num("p", "Price of 1 gram of this purity (type today's price)", 10000), num("m", "Making charge", 10), pick("by", "Making charge is", [["percent", "% of the gold value"], ["gram", "An amount for each gram"], ["flat", "One fixed amount"]]), num("t", "GST (%)", 3, 50)], o => {
    const r = M.goldPrice(n(o.w), s(o.u), n(o.p), n(o.m), s(o.by), n(o.t));
    return { rows: [["Price used (typed by you)", `${cash(n(o.p))} per gram`], ["Gold weight", `${M.trim(r.grams, 3)} g`], ["Gold value", cash(r.metal)], ["Making charge", cash(r.work)], ["GST", cash(r.gst)], ["Total to pay", cash(r.total)]],
      note: "This is not a live market price. The page uses the price in the box, and the first figure there is only an example. Use today's price for the purity you are buying (24K, 22K or 18K) from your jeweller. Stones, hallmarking fees and discounts are not included. GST rules can change." };
  }),
  "land-area-converter": calc([num("v", "Area", 1, 1e12, 0.0001), pick("u", "Unit", M.LAND.map(([k, l]) => [k, l]))], o => ({
    rows: M.landArea(n(o.v), s(o.u)).map(([l, x]) => [l, M.trim(x, x < 1 ? 6 : 4)]), note: "Bigha, katha and ankanam change from district to district. Check the size used in your land records before you buy or sell.",
  })),
  "inflation-calculator": calc([num("p", "Amount today", 100000), num("r", "Inflation (% a year)", 6, 100), num("y", "Years", 10, 100, 0.1)], o => {
    const f = (1 + n(o.r) / 100) ** n(o.y);
    return { rows: [["You will need, to buy the same things", cash(n(o.p) * f)], ["What this money will then be worth", cash(n(o.p) / f)], ["Prices will be higher by", pct((f - 1) * 100)]], note: "Assumes the same inflation every year. Real prices rise unevenly." };
  }),
  "cagr-calculator": calc([num("a", "Start value", 100000), num("b", "End value", 180000), num("y", "Years", 5, 200)], o => {
    const r = M.growth(n(o.a), n(o.b), n(o.y));
    return { rows: [["Growth a year (CAGR)", pct(r.cagr)], ["Total return (ROI)", pct(r.total)], ["Gain", cash(r.gain)], ["Years to double at this rate", r.doubling ? M.trim(r.doubling, 1) : "Never"], ["Rule of 72 says", r.doubling ? `${M.trim(72 / r.cagr, 1)} years` : "Never"]] };
  }),
  "profit-margin-calculator": calc([num("c", "Cost", 80), pick("by", "I know the", [["price", "Selling price"], ["margin", "Margin I want (%)"], ["markup", "Markup I want (%)"]]), num("x", "Price or percentage", 100)], o => {
    const r = M.margin(n(o.c), s(o.by), n(o.x));
    return { rows: [["Selling price", cash(r.price)], ["Profit", cash(r.profit)], ["Margin (profit ÷ price)", pct(r.margin)], ["Markup (profit ÷ cost)", pct(r.markup)]] };
  }),
  "break-even-calculator": calc([num("f", "Fixed costs", 50000), num("p", "Price of one unit", 200), num("c", "Cost of one unit", 120), num("g", "Profit you want", 0)], o => {
    const r = M.breakEven(n(o.f), n(o.p), n(o.c), n(o.g));
    return { rows: [["Units to break even", r.units.toLocaleString("en-US")], ["Sales at that point", cash(r.revenue)], ["Each unit adds", cash(r.each)], ["Units for the profit you want", r.goalUnits.toLocaleString("en-US")]] };
  }),
  "ad-metrics-calculator": calc([num("s", "Money spent", 5000), whole("i", "Views (impressions)", 200000, 1e12), whole("c", "Clicks", 2500, 1e12), whole("v", "Sales or sign-ups", 75, 1e12), num("r", "Revenue", 18000)], o => {
    const [spend, views, clicks, sales, rev] = [n(o.s), n(o.i), n(o.c), n(o.v), n(o.r)], per = (a: number, b: number, f: (x: number) => string) => b ? f(a / b) : "Not known";
    return { rows: [["Cost for 1,000 views (CPM)", per(spend * 1000, views, cash)], ["Cost for a click (CPC)", per(spend, clicks, cash)], ["Click rate (CTR)", per(clicks * 100, views, pct)], ["Conversion rate", per(sales * 100, clicks, pct)], ["Cost for a sale (CPA)", per(spend, sales, cash)], ["Return on ad spend (ROAS)", per(rev, spend, x => `${M.trim(x, 2)}×`)]] };
  }),
  "freelance-rate-calculator": calc([num("i", "Income you want in a year, after tax", 1200000), num("c", "Business costs in a year", 120000), num("t", "Tax (%)", 20, 99), num("w", "Weeks off in a year", 6, 51, 0.5), num("h", "Hours you can bill in a week", 25, 100, 0.5, 0.5)], o => {
    const r = M.freelanceRate(n(o.i), n(o.c), n(o.t), n(o.w), n(o.h));
    return { rows: [["Charge for an hour", cash(r.hourly)], ["Charge for an 8-hour day", cash(r.daily)], ["Money to bill in a year", cash(r.revenue)], ["Hours to bill in a year", M.trim(r.billable, 1)]], note: "A simple tax percentage, not a tax calculation." };
  }),
  "electricity-cost-calculator": calc([num("w", "Power (watts)", 1500, 1e7), whole("q", "How many of them", 1, 10000, 1), num("h", "Hours used in a day", 6, 24), whole("d", "Days", 30, 366, 1), num("p", "Price of one unit (kWh)", 8, 1e5)], o => {
    const day = n(o.w) * n(o.q) * n(o.h) / 1000, all = day * n(o.d);
    return { rows: [["Units used (kWh)", M.trim(all, 2)], ["Cost", cash(all * n(o.p))], ["Cost a day", cash(day * n(o.p))], ["Cost a year at this use", cash(day * 365 * n(o.p))]], note: "Bills with slabs, fixed charges or taxes will differ. An AC or fridge switches on and off, so it uses less than its label says." };
  }),
  "unit-price-calculator": { input: "text", inputLabel: "One product per line: name, price, size", sample: "Small pack, 95, 500 g\nBig pack, 340, 2 kg\nOffer pack, 180, 1 kg",
    run: ({ text }) => {
      const list = M.unitPrices(text), best = list[0]!;
      const rows = list.map(x => [x.name, cash(x.price), x.size, cash(x.each),
        best.each === 0 ? (x.each === 0 ? "Free" : "Not applicable") : pct((x.each / best.each - 1) * 100)]);
      const note = `Best value: ${best.name}` + (best.each === 0 ? ". Percentage comparisons are unavailable when the cheapest option is free." : "");
      return { table: { head: ["Product", "Price", "Size", `Price for ${best.per}`, "Costs more by"], rows }, note };
    } },
  "quadratic-solver": calc([num("a", "a", 1, 1e9, 0.0001, -1e9), num("b", "b", -5, 1e9, 0.0001, -1e9), num("c", "c", 6, 1e9, 0.0001, -1e9)], o => {
    const r = M.quadratic(n(o.a), n(o.b), n(o.c));
    return { rows: [...r.roots.map((x, i): [string, string] => [r.roots.length > 1 ? `x${i ? "₂" : "₁"}` : "x", x]), ["Discriminant (b² − 4ac)", M.quadraticValue(r.discriminant)], ...(r.vertex ? [["Turning point", `(${M.quadraticValue(r.vertex[0])}, ${M.quadraticValue(r.vertex[1])})`] as [string, string]] : [])], note: "Solves ax² + bx + c = 0." };
  }),

  // ---------------- Data and developer
  "json-diff": { input: "text", inputLabel: "First JSON", sample: '{"name":"Asha","age":31,"tags":["a","b"]}', second: { label: "Second JSON", sample: '{"name":"Asha","age":32,"tags":["a"],"city":"Pune"}' },
    run: ({ text, text2 }) => { if (!text2?.trim()) return { note: "Paste the second JSON to compare." }; const d = E.jsonDiff(text, text2); return d.length ? { table: { head: ["Path", "Change", "First", "Second"], rows: d.slice(0, 1000).map(x => [x.path, x.kind, x.from, x.to]) }, note: `${d.length} difference${d.length > 1 ? "s" : ""}${d.length > 1000 ? "; the first 1,000 are shown" : ""}. The order of keys is ignored.` } : { note: "No differences. The order of keys is ignored." }; } },
  "json-to-sql": { input: "text", inputLabel: "JSON", sample: '[{"id":1,"name":"Asha","active":true},{"id":2,"name":"O\'Neil","active":false}]', options: [{ key: "table", label: "Table name", type: "text", default: "people" }, pick("d", "Quote names for", [["standard", "PostgreSQL, SQLite"], ["postgres", "PostgreSQL only"], ["mysql", "MySQL"]])],
    run: ({ text }, o) => ({ text: E.jsonToSql(text, s(o.table), o.d === "mysql", o.d === "postgres"), note: "Column types are guessed from the values. Check them before you run this." }), outputLabel: "SQL", file: () => "data.sql", mime: "text/plain" },
  "html-to-markdown": { input: "text", inputLabel: "HTML", sample: "<h1>Trip notes</h1><p>Pack <strong>light</strong> and see <a href=\"https://example.com\">the map</a>.</p><ul><li>Water</li><li>Hat</li></ul>", run: ({ text }) => ({ text: E.htmlToMarkdown(text) }), outputLabel: "Markdown", file: () => "page.md", mime: "text/markdown" },
  "curl-converter": { input: "text", inputLabel: "cURL command", sample: "curl -X POST https://api.example.com/items -H 'Content-Type: application/json' -d '{\"name\":\"Asha\"}'", options: [pick("to", "Convert to", [["fetch", "JavaScript (fetch)"], ["axios", "JavaScript (axios)"], ["python", "Python (requests)"]])],
    run: ({ text }, o) => ({ text: E.curlTo(text, s(o.to)), note: "Nothing is sent. Remove passwords and tokens before you share the code." }), outputLabel: "Code" },
  "gitignore-generator": { input: "none", options: [pick("k", "Project type", Object.keys(E.IGNORE).map(k => [k, k])), { key: "env", label: "Secrets (.env, keys)", type: "check", default: true }, { key: "os", label: "macOS and Windows files", type: "check", default: true }, { key: "ed", label: "Editor files", type: "check", default: true }],
    run: (_, o) => ({ text: E.gitignore(s(o.k), !!o.env, !!o.os, !!o.ed) }), outputLabel: ".gitignore", file: () => "gitignore.txt" },
  "ascii-table": { input: "none", run: () => ({ table: { head: ["Decimal", "Hex", "Octal", "Binary", "Character"], rows: E.asciiTable() } }) },
  "ip-range-to-cidr": calc([{ key: "a", label: "First address", type: "text", default: "192.168.1.10" }, { key: "b", label: "Last address", type: "text", default: "192.168.1.50" }], o => { const l = E.rangeToCidr(s(o.a), s(o.b)); return { text: l.join("\n"), note: `${l.length} block${l.length > 1 ? "s" : ""}` }; }),
  "ipv6-calculator": { input: "text", short: true, inputLabel: "IPv6 address, with or without a prefix", placeholder: "2001:db8::1/64", sample: "2001:db8::1/64",
    run: ({ text }) => { const r = E.ipv6(text); return { rows: [["Short form", r.short], ["Full form", r.full], ...(r.prefix !== undefined ? [["First address", r.first], ["Last address", r.last], ["Addresses", r.count.toLocaleString("en-US")]] as [string, string][] : [])] }; } },
  "utm-builder": { input: "text", short: true, inputLabel: "Web address", placeholder: "https://example.com/sale", sample: "https://example.com/sale", options: [{ key: "source", label: "Source", type: "text", default: "newsletter" }, { key: "medium", label: "Medium", type: "text", default: "email" }, { key: "campaign", label: "Campaign", type: "text", default: "" }, { key: "term", label: "Term", type: "text", default: "" }, { key: "content", label: "Content", type: "text", default: "" }],
    run: ({ text }, o) => ({ text: E.utmLink(text, { source: s(o.source), medium: s(o.medium), campaign: s(o.campaign), term: s(o.term), content: s(o.content) }) }), outputLabel: "Link" },
  "mock-data-generator": { input: "none", regenerate: "Generate new", options: [whole("c", "How many people", 10, 5000, 1), pick("f", "Format", [["csv", "CSV"], ["json", "JSON"], ["sql", "SQL"]])],
    run: (_, o) => { const p = E.people(n(o.c)), j = JSON.stringify(p, null, 2); return { text: o.f === "json" ? j : o.f === "sql" ? E.jsonToSql(j, "people", false) : [Object.keys(p[0]!).join(","), ...p.map(x => Object.values(x).join(","))].join("\n") + "\n", note: "Made-up people for testing. Every email uses example.com, which belongs to nobody." }; }, file: o => `people.${s(o.f)}` },

  // ---------------- Security
  "svg-optimizer": { input: "text", inputLabel: "SVG code", sample: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">\n  <!-- a heart -->\n  <path fill="#c0392b" d="M 12.000001 21.3499999 L 10.5500012 20.0300 C 5.4 15.36 2 12.28 2 8.5 C 2 5.42 4.42 3 7.5 3 L 12 5.0899 Z"/>\n</svg>', options: [pick("p", "Decimal places", [["2", "2 (icons and logos)"], ["1", "1 (smallest)"], ["3", "3 (fine drawings)"], ["5", "5 (almost no change)"]])],
    run: ({ text }, o) => { const t = E.optimizeSvg(text, n(o.p)), risky = E.cleanSvg(text).removed, a = new TextEncoder().encode(text).length, b = new TextEncoder().encode(t).length; return { text: t, note: `${a} bytes to ${b} bytes (${Math.max(0, Math.round((1 - b / a) * 100))}% smaller). ${risky ? `${risky} unsafe part${risky === 1 ? "" : "s"} removed, such as a script or a script link. ` : ""}Compare both pictures before you replace the original.` }; }, outputLabel: "Smaller SVG", file: () => "optimized.svg" },
  "url-cleaner": { input: "text", inputLabel: "Links, or text with links in it", sample: "https://example.com/shoes?color=red&utm_source=mail&fbclid=abc123", run: ({ text }) => { const r = E.cleanLinks(text); return { text: r.text, note: `${r.removed} tracking tag${r.removed === 1 ? "" : "s"} removed. The links are not opened.` }; }, outputLabel: "Clean links" },
  "key-pair-generator": { input: "none", regenerate: "Generate new", options: [pick("k", "Key type", [["Ed25519", "Ed25519"], ["P-256", "ECDSA P-256"], ["P-384", "ECDSA P-384"], ["RSA-2048", "RSA 2048"], ["RSA-4096", "RSA 4096"]])],
    run: async (_, o) => ({ text: await E.keyPair(s(o.k)), note: "Made on this device and never sent. Keep the private key secret and store a copy safely: if you lose it, nobody can get it back. For a key that guards real money or servers, use your own computer's key tools." }), outputLabel: "Keys (PEM)", file: () => "keys.pem" },
  "jwt-generator": { input: "text", inputLabel: "Payload (JSON)", sample: '{"sub":"1234","name":"Asha"}', options: [{ key: "key", label: "Secret", type: "text", default: "test-secret" }, pick("b", "Algorithm", [["256", "HS256"], ["384", "HS384"], ["512", "HS512"]]), whole("m", "Expires after (minutes, 0 for never)", 60, 525600)],
    run: async ({ text }, o) => ({ text: await E.signJwt(text, s(o.key), s(o.b), n(o.m)), note: `${s(o.key).length < n(o.b) / 8 ? `This secret is weak: HS${s(o.b)} needs at least ${n(o.b) / 8} random characters. Anyone can guess a short one and forge tokens. ` : ""}Made on this device and never sent. For testing. Keep a copy of the secret: it can't be read back from the token. Don't paste a live production secret into any web page.` }), outputLabel: "Token" },
  "text-encryptor": { input: "text", inputLabel: "Text", sample: "Meet me at 6 near the library.", options: [pick("mode", "Do", [["lock", "Lock (encrypt)"], ["unlock", "Unlock (decrypt)"]]), { key: "pass", label: "Passphrase", type: "text", default: "" }],
    run: async ({ text }, o) => !o.pass || (o.mode === "lock" && s(o.pass).length < 8) ? { note: "Enter a passphrase of at least 8 characters." } : { text: o.mode === "lock" ? await E.lockText(text, s(o.pass)) : await E.unlockText(text, s(o.pass)), note: "AES-256, on this device. Nothing is sent. If you forget the passphrase, nobody can get the text back. A short or common passphrase can be guessed. Send the passphrase separately from the locked text." }, outputLabel: "Result", file: o => o.mode === "unlock" ? "unlocked.txt" : "locked.txt" },
};
