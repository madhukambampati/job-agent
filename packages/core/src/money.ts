/** Read the decimal representation, including exponent notation, without binary rounding. */
export function fraction(value: number): [bigint, bigint] {
  if (!Number.isFinite(value) || value < 0) throw new RangeError("Enter a non-negative amount.");
  const [mantissa, exponent = "0"] = String(value).split("e");
  const [whole, tail = ""] = mantissa.split(".");
  const shift = Number(exponent) - tail.length;
  const coefficient = BigInt(whole + tail);
  return shift < 0 ? [coefficient, 10n ** BigInt(-shift)] : [coefficient * 10n ** BigInt(shift), 1n];
}

/** Bill and tip in whole minor units. Round half up once per amount, before allocating shares. */
export function billWithTip(bill: number, percent: number, digits = 2) {
  if (!Number.isInteger(digits) || digits < 0 || digits > 4) throw new RangeError("Invalid currency precision.");
  const [amount, unit] = fraction(bill);
  const [rate, rateUnit] = fraction(percent);
  const scale = 10n ** BigInt(digits);
  const base = (amount * scale + unit / 2n) / unit;
  const divisor = 100n * rateUnit;
  const tip = (base * rate + divisor / 2n) / divisor;
  return { tip: Number(tip), grand: Number(base + tip) };
}
