/**
 * Unit conversion with exact definitions (SI, the 1959 international yard and pound, US customary
 * liquid measures, IEC binary prefixes). Each unit is a factor to the base unit of its quantity,
 * except temperature, which is affine.
 */
export interface Unit { id: string; name: string; factor?: number; toBase?: (v: number) => number; fromBase?: (v: number) => number }
export interface Quantity { id: string; name: string; units: Unit[] }

const u = (id: string, name: string, factor: number): Unit => ({ id, name, factor });
const INCH = 0.0254, FOOT = 0.3048, YARD = 0.9144, MILE = 1609.344, LB = 0.45359237, USGAL = 3.785411784, IMPGAL = 4.54609;

export const QUANTITIES: Quantity[] = [
  { id: "length", name: "Length", units: [u("mm", "Millimetre", 0.001), u("cm", "Centimetre", 0.01), u("m", "Metre", 1), u("km", "Kilometre", 1000), u("in", "Inch", INCH), u("ft", "Foot", FOOT), u("yd", "Yard", YARD), u("mi", "Mile", MILE), u("nmi", "Nautical mile", 1852)] },
  { id: "mass", name: "Weight (mass)", units: [u("mg", "Milligram", 1e-6), u("g", "Gram", 0.001), u("kg", "Kilogram", 1), u("t", "Tonne", 1000), u("oz", "Ounce", LB / 16), u("lb", "Pound", LB), u("st", "Stone", LB * 14)] },
  { id: "temperature", name: "Temperature", units: [
    { id: "c", name: "Celsius", toBase: (v) => v, fromBase: (v) => v },
    { id: "f", name: "Fahrenheit", toBase: (v) => ((v - 32) * 5) / 9, fromBase: (v) => (v * 9) / 5 + 32 },
    { id: "k", name: "Kelvin", toBase: (v) => v - 273.15, fromBase: (v) => v + 273.15 },
  ] },
  { id: "volume", name: "Volume", units: [u("ml", "Millilitre", 0.001), u("l", "Litre", 1), u("m3", "Cubic metre", 1000), u("tsp", "US teaspoon", USGAL / 768), u("tbsp", "US tablespoon", USGAL / 256), u("floz", "US fluid ounce", USGAL / 128), u("cup", "US cup", USGAL / 16), u("pt", "US pint", USGAL / 8), u("gal", "US gallon", USGAL), u("impgal", "Imperial gallon", IMPGAL), u("imppt", "Imperial pint", IMPGAL / 8)] },
  { id: "area", name: "Area", units: [u("cm2", "Square centimetre", 1e-4), u("m2", "Square metre", 1), u("ha", "Hectare", 1e4), u("km2", "Square kilometre", 1e6), u("in2", "Square inch", INCH ** 2), u("ft2", "Square foot", FOOT ** 2), u("yd2", "Square yard", YARD ** 2), u("acre", "Acre", 4046.8564224), u("mi2", "Square mile", MILE ** 2)] },
  { id: "speed", name: "Speed", units: [u("mps", "Metres per second", 1), u("kmh", "Kilometres per hour", 1000 / 3600), u("mph", "Miles per hour", MILE / 3600), u("kn", "Knot", 1852 / 3600), u("fps", "Feet per second", FOOT)] },
  { id: "data", name: "Digital storage", units: [u("b", "Byte", 1), u("kb", "Kilobyte (1000)", 1e3), u("mb", "Megabyte (1000²)", 1e6), u("gb", "Gigabyte (1000³)", 1e9), u("tb", "Terabyte (1000⁴)", 1e12), u("kib", "Kibibyte (1024)", 1024), u("mib", "Mebibyte (1024²)", 1024 ** 2), u("gib", "Gibibyte (1024³)", 1024 ** 3), u("tib", "Tebibyte (1024⁴)", 1024 ** 4), u("bit", "Bit", 1 / 8)] },
  { id: "time", name: "Time", units: [u("s", "Second", 1), u("min", "Minute", 60), u("h", "Hour", 3600), u("d", "Day", 86400), u("wk", "Week", 604800), u("yr", "Year (365 days)", 31536000)] },
];

export function convert(q: Quantity, from: string, to: string, v: number): number {
  const a = q.units.find((x) => x.id === from), b = q.units.find((x) => x.id === to);
  if (!a || !b) throw new Error("Unknown unit");
  const base = a.toBase ? a.toBase(v) : v * a.factor!;
  return b.fromBase ? b.fromBase(base) : base / b.factor!;
}

/** Up to 10 significant digits, without float noise or exponent for everyday sizes. */
export function display(n: number, locale?: string): string {
  if (!Number.isFinite(n)) return "—";
  if (n !== 0 && (Math.abs(n) >= 1e15 || Math.abs(n) < 1e-6)) return n.toExponential(6);
  return Number(n.toPrecision(10)).toLocaleString(locale, { maximumFractionDigits: 10 });
}
