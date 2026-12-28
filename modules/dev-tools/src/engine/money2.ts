/** Savings, gold, land and small-business arithmetic. Rates always come from the user: they change. */

import { decimalFraction } from "@platform/core";

const need = (ok: boolean, message: string) => { if (!ok) throw new Error(message); };
/** Money to two decimals, grouped the Indian (12,34,567.00) or international way. */
export const cash = (n: number, indian = true) => {
  need(Number.isFinite(n) && Math.abs(n) < 1e15, "These numbers give a result too large to show.");
  return (Math.round((n + Number.EPSILON) * 100) / 100 || 0).toLocaleString(indian ? "en-IN" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
export const trim = (n: number, digits = 4) => (Number(n.toFixed(digits)) || 0).toLocaleString("en-US", { maximumFractionDigits: digits });

/** Fixed deposit. `perYear` is how often interest is added; 0 means simple interest paid out. */
export function fixedDeposit(principal: number, rate: number, years: number, perYear: number) {
  need(years > 0, "Enter a period longer than zero.");
  const maturity = perYear ? principal * (1 + rate / 100 / perYear) ** (perYear * years) : principal * (1 + rate / 100 * years);
  return { maturity, interest: maturity - principal, yield: perYear ? ((1 + rate / 100 / perYear) ** perYear - 1) * 100 : rate };
}

/** Recurring deposit the way Indian banks work it out: each instalment earns interest compounded quarterly. */
export function recurringDeposit(monthly: number, rate: number, months: number) {
  let maturity = 0;
  for (let left = months; left >= 1; left--) maturity += monthly * (1 + rate / 400) ** (left / 3);
  return { deposited: monthly * months, maturity, interest: maturity - monthly * months };
}

export interface PpfYear { year: number; deposit: number; interest: number; balance: number }
/** PPF: interest is worked out each month on the balance and added once a year. */
export function ppf(yearly: number, rate: number, years: number, monthly: boolean): PpfYear[] {
  const out: PpfYear[] = [];
  let balance = 0;
  for (let year = 1; year <= years; year++) {
    let interest = 0;
    for (let m = 0; m < 12; m++) {
      if (monthly) balance += yearly / 12;
      else if (!m) balance += yearly;
      interest += balance * rate / 1200;
    }
    interest = Math.round(interest);
    balance += interest;
    out.push({ year, deposit: yearly, interest, balance });
  }
  return out;
}

/** Monthly investing at the start of each month, with an optional yearly raise and starting amount. */
export function sip(monthly: number, rate: number, years: number, stepUp: number, lump: number) {
  const r = rate / 1200;
  let value = lump, paid = lump, amount = monthly;
  const rows: { year: number; paid: number; value: number }[] = [];
  for (let year = 1; year <= years; year++) {
    for (let m = 0; m < 12; m++) { value = (value + amount) * (1 + r); paid += amount; }
    rows.push({ year, paid, value });
    amount *= 1 + stepUp / 100;
  }
  return { paid, value, gain: value - paid, rows };
}

export const GOLD_UNITS: Record<string, number> = { g: 1, tola: 11.6638038, ten: 10, pavan: 8, oz: 31.1034768 };
export function goldPrice(weight: number, unit: string, perGram: number, making: number, makingBy: string, tax: number) {
  const grams = weight * GOLD_UNITS[unit]!, metal = grams * perGram;
  const work = makingBy === "gram" ? grams * making : makingBy === "flat" ? making : metal * making / 100;
  const gst = (metal + work) * tax / 100;
  return { grams, metal, work, gst, total: metal + work + gst };
}

const FT2 = 0.09290304;
/** Square metres in each unit. Bigha and katha differ by state, so each entry says which one it is. */
export const LAND: [string, string, number][] = [
  ["acre", "Acre", 43560 * FT2], ["gunta", "Gunta (121 sq yd)", 1089 * FT2], ["cent", "Cent (1/100 acre)", 435.6 * FT2],
  ["yard", "Square yard (gaj)", 9 * FT2], ["ft", "Square foot", FT2], ["m", "Square metre", 1], ["hectare", "Hectare", 10000],
  ["ankanam", "Ankanam (72 sq ft)", 72 * FT2], ["ground", "Ground (2,400 sq ft)", 2400 * FT2],
  ["bigha-w", "Bigha (West Bengal, Assam: 14,400 sq ft)", 14400 * FT2], ["bigha-g", "Bigha (Gujarat: 17,424 sq ft)", 17424 * FT2], ["bigha-p", "Bigha (pucca: 27,225 sq ft)", 27225 * FT2],
  ["katha", "Katha (West Bengal: 720 sq ft)", 720 * FT2], ["kanal", "Kanal (5,445 sq ft)", 5445 * FT2], ["marla", "Marla (272.25 sq ft)", 272.25 * FT2],
];
export function landArea(value: number, from: string): [string, number][] {
  const m2 = value * LAND.find(u => u[0] === from)![2];
  return LAND.map(([, label, size]) => [label, m2 / size]);
}

export function growth(start: number, end: number, years: number) {
  need(start > 0 && years > 0, "The start value and the years must be more than zero.");
  const cagr = ((end / start) ** (1 / years) - 1) * 100;
  return { cagr, total: (end / start - 1) * 100, gain: end - start, doubling: cagr > 0 ? Math.log(2) / Math.log(1 + cagr / 100) : null };
}

export function margin(cost: number, by: string, x: number) {
  need(cost > 0, "Enter a cost above zero.");
  need(by !== "margin" || x < 100, "A margin must be below 100%.");
  const price = by === "price" ? x : by === "margin" ? cost / (1 - x / 100) : cost * (1 + x / 100);
  need(price > 0, "Enter a price above zero.");
  return { price, profit: price - cost, margin: (price - cost) / price * 100, markup: (price - cost) / cost * 100 };
}

// Align the input decimals before subtraction. Both the unit threshold and
// the sign of the discriminant depend on the exact result of that step.
function scaledDecimals(...values: number[]) {
  const parts = values.map(value => decimalFraction(Math.abs(value)));
  const scale = parts.reduce((largest, [, unit]) => unit > largest ? unit : largest, 1n);
  const integers = parts.map(([amount, unit], i) => (values[i]! < 0 ? -amount : amount) * (scale / unit));
  const places = scale.toString().length - 1;
  return { integers, decimal: (amount: bigint, power = 1) => Number(`${amount}e-${places * power}`) };
}

export function breakEven(fixed: number, price: number, unitCost: number, goal: number) {
  need(price > unitCost, "The price must be more than the cost of one unit, or you never break even.");
  const { integers: [costs, sale, cost, profit], decimal } = scaledDecimals(fixed, price, unitCost, goal);
  const margin = sale - cost;
  const required = (amount: bigint) => (amount + margin - 1n) / margin;
  const units = required(costs), goalUnits = required(costs + profit);
  need(goalUnits <= BigInt(Number.MAX_SAFE_INTEGER), "These numbers give a result too large to show.");
  return { units: Number(units), revenue: decimal(units * sale), each: decimal(margin), goalUnits: Number(goalUnits) };
}

export function freelanceRate(income: number, costs: number, tax: number, weeksOff: number, hours: number) {
  need(tax < 100 && weeksOff < 52 && hours > 0, "Leave at least one working week and a tax rate below 100%.");
  const revenue = income / (1 - tax / 100) + costs, billable = (52 - weeksOff) * hours;
  return { revenue, billable, hourly: revenue / billable, daily: revenue / billable * 8 };
}

const UNIT: Record<string, [string, number]> = { g: ["100 g", 100], gm: ["100 g", 100], kg: ["100 g", .1], mg: ["100 g", 1e5], ml: ["100 ml", 100], l: ["100 ml", .1], ltr: ["100 ml", .1], oz: ["1 oz", 1], lb: ["1 oz", 1 / 16], "": ["1 piece", 1] };
const UNIT_WORDS: Record<string, string> = { gram: "g", gms: "g", gr: "g", kilo: "kg", kilogram: "kg", kgs: "kg", milligram: "mg", millilitre: "ml", milliliter: "ml", litre: "l", liter: "l", lt: "l", ltrs: "l", ounce: "oz", pound: "lb", pc: "", pcs: "", piece: "", item: "", unit: "", nos: "", no: "" };
const unitOf = (word: string) => { const w = word.toLowerCase(), one = w.replace(/s$/, ""); return UNIT[w] ?? UNIT[UNIT_WORDS[w] ?? UNIT_WORDS[one] ?? one]; };
/** One product per line: name, price, size. The cheapest per unit comes first. */
export function unitPrices(text: string) {
  const list = text.split("\n").filter(l => l.trim()).map((line, i) => {
    const p = line.split(","), size = p.at(-1)!.trim().match(/^([\d.]+)\s*([a-z]*)$/i), price = Number(p.at(-2)?.trim());
    const unit = size && unitOf(size[2]!);
    if (p.length < 3 || !unit || !(price >= 0) || !p.at(-2)!.trim() || !(Number(size![1]) > 0)) throw new Error(`Line ${i + 1}: write a name, a price and a size, for example: Rice, 320, 5 kg`);
    return { name: p.slice(0, -2).join(",").trim(), price, size: size![0]!, per: unit[0], each: price / Number(size![1]) * unit[1] };
  });
  need(new Set(list.map(x => x.per)).size === 1, "Compare the same kind of size: all weights, all volumes or all counts.");
  return list.sort((a, b) => a.each - b.each);
}

/** Preserve the sign of a tiny nonzero result, especially the discriminant. */
export function quadraticValue(n: number): string {
  const rounded = trim(n, 6);
  return n !== 0 && rounded === "0" ? Number(n.toPrecision(6)).toExponential() : rounded;
}

export function quadratic(a: number, b: number, c: number): { roots: string[]; discriminant: number; vertex?: [number, number] } {
  if (!a) { need(b !== 0, "With a = 0 and b = 0 there is nothing to solve."); return { roots: [quadraticValue(-c / b)], discriminant: b * b }; }
  const { integers: [A, B, C], decimal } = scaledDecimals(a, b, c);
  const d = decimal(B * B - 4n * A * C, 2);
  const vertex: [number, number] = [-b / (2 * a), -d / (4 * a)];
  if (d < 0) { const re = quadraticValue(-b / (2 * a)), im = quadraticValue(Math.sqrt(-d) / Math.abs(2 * a)); return { roots: [`${re} + ${im}i`, `${re} − ${im}i`], discriminant: d, vertex }; }
  // Avoids losing digits when b² is much larger than 4ac.
  const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(d)) / 2, x = q ? [q / a, c / q] : [0, 0];
  return { roots: d ? x.sort((m, n) => m - n).map(quadraticValue) : [quadraticValue(-b / (2 * a))], discriminant: d, vertex };
}
