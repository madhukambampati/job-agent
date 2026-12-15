import { decimalFraction } from "@platform/core";

// Non-negative ratios. Round once before distributing whole cents.
const round = (numerator: bigint, denominator: bigint) => (numerator + denominator / 2n) / denominator;

export function formatCents(cents: bigint): string {
  // A trip at the upper input limits can exceed Number.MAX_SAFE_INTEGER in cents.
  return `${(cents / 100n).toLocaleString("en")}.${String(cents % 100n).padStart(2, "0")}`;
}

/** Give the first people one extra cent each, just as in Bill Splitter. */
export function paymentRows(total: bigint, people: number, equalLabel: string): [string, string][] {
  if (!Number.isInteger(people) || people < 1 || people > 100) throw new Error("Enter a whole number of people from 1 to 100.");
  const share = total / BigInt(people);
  const extra = Number(total % BigInt(people));
  if (!extra) return [[equalLabel, formatCents(share)]];
  const label = (first: number, last: number) => first === last ? `Person ${first} pays` : `People ${first}–${last} (each)`;
  return [[label(1, extra), formatCents(share + 1n)], [label(extra + 1, people), formatCents(share)]];
}

export function taxCents(amount: number, rate: number, mode: "add" | "remove") {
  const [value, unit] = decimalFraction(amount);
  const [percent, scale] = decimalFraction(rate);
  const cents = round(value * 100n, unit);
  // When removing tax, the rate applies to the net. Derive the net by
  // subtraction so an exact half-cent never rounds up on both sides.
  const tax = round(cents * percent, 100n * scale + (mode === "remove" ? percent : 0n));
  const gross = mode === "add" ? cents + tax : cents;
  return { net: gross - tax, tax, gross };
}

export function fuelCost(distance: number, economy: number, unit: string, price: number) {
  const [km, kmScale] = decimalFraction(distance);
  const [eff, effScale] = decimalFraction(economy);
  const [cost, costScale] = decimalFraction(price);
  let numerator = km * effScale, denominator = kmScale * eff;
  if (unit === "l100") {
    numerator = km * eff;
    denominator = kmScale * effScale * 100n;
  } else if (unit === "mpgus" || unit === "mpguk") {
    // Litres per gallon divided by km per mile, both scaled by 10^9.
    numerator *= unit === "mpgus" ? 3_785_411_784n : 4_546_090_000n;
    denominator *= 1_609_344_000n;
  }
  // The rounded volume is for display only. Price the full volume.
  const hundredths = round(100n * numerator, denominator);
  return {
    litres: `${hundredths / 100n}.${String(hundredths % 100n).padStart(2, "0")}`,
    cost: round(100n * numerator * cost, denominator * costScale),
  };
}
