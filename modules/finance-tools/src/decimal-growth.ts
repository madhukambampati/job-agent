/** Fixed-point arithmetic for compound growth. Keep 80 decimal places until display rounding. */
const SCALE = 10n ** 80n;
const multiply = (a: bigint, b: bigint) => a * b / SCALE;
function power(base: bigint, n: number): bigint {
  let out = SCALE;
  for (; n > 0; n = Math.floor(n / 2), base = multiply(base, base)) if (n % 2) out = multiply(out, base);
  return out;
}
function decimal(n: number): bigint {
  const [mantissa, exponent = "0"] = String(n).split("e");
  const [whole, fraction = ""] = mantissa!.split(".");
  const shift = 80 + Number(exponent) - fraction.length;
  const digits = BigInt(whole! + fraction);
  return shift >= 0 ? digits * 10n ** BigInt(shift) : digits / 10n ** BigInt(-shift);
}
function twelfthRoot(n: bigint): bigint {
  let lo = 0n, hi = 2n * SCALE;
  while (power(hi, 12) < n) hi *= 2n;
  while (hi - lo > 1n) {
    const mid = (lo + hi) / 2n;
    if (power(mid, 12) <= n) lo = mid; else hi = mid;
  }
  return lo;
}
function amount(n: bigint, digits: number): string {
  const sign = n < 0n ? "-" : "";
  if (n < 0n) n = -n;
  const scale = 10n ** BigInt(digits), minor = (n + SCALE / (scale * 2n)) / (SCALE / scale);
  return `${minor ? sign : ""}${minor / scale}${digits ? `.${String(minor % scale).padStart(digits, "0")}` : ""}`;
}

export function decimalGrowth(principal: number, ratePct: number, perYear: number, monthly: number, digits = 2) {
  const p = decimal(principal), deposit = decimal(monthly);
  const period = SCALE + decimal(ratePct) / BigInt(100 * perYear);
  const month = perYear === 12 ? period : twelfthRoot(power(period, perYear));
  return (months: number) => {
    // Whole compounding periods use the nominal rate directly, without an intermediate root.
    const periods = months * perYear / 12;
    const growth = Number.isInteger(periods) ? power(period, periods) : power(month, months);
    const balance = multiply(p, growth) + (month === SCALE ? deposit * BigInt(months) : deposit * (growth - SCALE) / (month - SCALE));
    const deposits = p + deposit * BigInt(months);
    return { balance: amount(balance, digits), deposits: amount(deposits, digits), interest: amount(balance - deposits, digits) };
  };
}
