const currencies = new Set(Intl.supportedValuesOf('currency'));
const periods = new Set(['year', 'month', 'fortnight', 'week', 'hour']);
const symbols = new Map([
  ['US$', 'USD'], ['CA$', 'CAD'], ['AU$', 'AUD'], ['NZ$', 'NZD'], ['HK$', 'HKD'],
  ['€', 'EUR'], ['£', 'GBP'], ['₹', 'INR'], ['yen', 'JPY'], ['yuan', 'CNY'],
]);

// Consider currency markers only at the exact advertised endpoints. A USD
// equipment allowance in a CAD job is not evidence for an annual USD salary.
function suspectCurrency({ description, location, remoteEligibility, countries }, { min, max, currency, interval }) {
  let confirmed = false;
  const amounts = /(?<![\d.,])(?:\d{1,3}(?:[, \u202f]\d{3})+|\d+)(?:\.\d+)?(?!\d)/g;
  for (const match of description.matchAll(amounts)) {
    const value = Number(match[0].replace(/[, \u202f]/g, ''));
    if (value !== min && value !== max) continue;
    const end = match.index + match[0].length;
    const before = description.slice(Math.max(0, match.index - 12), match.index);
    const after = description.slice(end, end + 12);
    const prefix = before.match(/(?:^|[^a-z])([a-z]{3}|[a-z]{2}\$|[¥￥€£₹])\s*\$?\s*$/i)?.[1];
    const suffix = after.match(/^\s*([a-z]{3,4}|[¥￥€£₹])(?=$|[^a-z])/i)?.[1];
    for (const token of [prefix, suffix]) {
      if (!token) continue;
      // The yen and yuan signs are ambiguous. Never pick between them.
      if (/[¥￥]/.test(token) && !['CNY', 'JPY'].includes(currency)) return true;
      const code = symbols.get(token) ?? symbols.get(token.toLowerCase()) ?? token;
      if (!currencies.has(code)) continue;
      if (code !== currency) return true;
      confirmed = true;
    }
  }
  // Require positive location evidence. Japan does not have a separate
  // country index yet. An unrecognized location alone is insufficient.
  const outsideUS = !countries.includes('united-states') && !/\b(?:US|U\.S\.?|Americas|North America)\b/i.test(location)
    && (countries.some(key => key !== 'other') || /\b(?:Japan|Tokyo)\b/i.test(location));
  return !confirmed && currency === 'USD' && interval === 'year' && min >= 1_000_000
    && remoteEligibility === 'restricted' && outsideUS;
}

// Same output for new listings and older snapshots. An unreliable range
// must disappear from both the visible card and the numeric salary filter.
export function salaryFields(job, salary) {
  const { currency, min, max, interval } = salary;
  if (!periods.has(interval) || !currencies.has(currency) || !Number.isFinite(min) || min <= 0
      || !Number.isFinite(max) || max < min || suspectCurrency(job, salary)) {
    return { salary:undefined, salaryText:'' };
  }
  const range = min.toLocaleString('en-US') + (min === max ? '' : '–' + max.toLocaleString('en-US'));
  return { salary:{ currency, min, max, interval }, salaryText:currency + ' ' + range + ' / ' + interval };
}
