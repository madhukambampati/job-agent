/**
 * Invoice arithmetic. All money is held as integer minor units (cents, paise, yen…) in
 * BigInt, decimal input is parsed exactly from strings, and every rounding step is
 * half-away-from-zero, so totals never drift by a cent through binary floating point.
 *
 * This module does arithmetic only. It does not know which taxes apply to anyone; the
 * user enters each rate.
 */

export interface Party {
  name: string;
  address: string;
  email: string;
  phone: string;
  taxId: string;
}

export interface LineItem {
  id: string;
  description: string;
  /** Decimal string, up to 4 decimal places (e.g. "1.5" hours). */
  quantity: string;
  /** Decimal string in major units (e.g. "19.99"); up to 4 decimals beyond the currency's. */
  unitPrice: string;
  /** Percent as a decimal string, up to 3 decimal places (e.g. "18" or "8.875"). */
  taxRate: string;
}

export interface Invoice {
  version: 1;
  /** Document title, e.g. "Invoice", "Tax Invoice", "Quote". */
  title: string;
  /** Label for tax lines, e.g. "Tax", "GST", "VAT", "Sales tax". */
  taxLabel: string;
  number: string;
  issueDate: string;
  dueDate: string;
  /** ISO 4217 code. */
  currency: string;
  seller: Party;
  client: Party;
  items: LineItem[];
  discount: { type: "percent" | "amount"; value: string };
  shipping: string;
  amountPaid: string;
  notes: string;
  terms: string;
  /** data: URL of a PNG, JPEG or WebP logo, validated by file signature. */
  logo?: string;
}

export const emptyParty = (): Party => ({ name: "", address: "", email: "", phone: "", taxId: "" });

let idCounter = 0;
export const newItemId = () => `item-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;

export function emptyInvoice(today = new Date()): Invoice {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const due = new Date(today);
  due.setDate(due.getDate() + 30);
  return {
    version: 1,
    title: "Invoice",
    taxLabel: "Tax",
    number: "INV-0001",
    issueDate: iso(today),
    dueDate: iso(due),
    currency: "USD",
    seller: emptyParty(),
    client: emptyParty(),
    items: [{ id: newItemId(), description: "", quantity: "1", unitPrice: "", taxRate: "0" }],
    discount: { type: "percent", value: "" },
    shipping: "",
    amountPaid: "",
    notes: "",
    terms: "",
  };
}

// ---------------------------------------------------------------- exact decimals

export class InvoiceInputError extends Error {}

/**
 * Parses a decimal string into an integer scaled by 10^scale, rounding half away from zero
 * if it has more decimals. Accepts "1,234.5" (comma thousands separators) and surrounding
 * spaces. Returns null for an empty string.
 */
export function parseScaled(input: string, scale: number): bigint | null {
  let s = input.trim();
  if (s.includes(",")) {
    if (!/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d*)?$/.test(s)) throw new InvoiceInputError(`"${input}" is not a number`);
    s = s.replace(/,/g, "");
  }
  if (s === "") return null;
  const m = /^([+-])?(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || (m[2] === "" && (m[3] ?? "") === "")) throw new InvoiceInputError(`"${input}" is not a number`);
  const neg = m[1] === "-";
  const whole = m[2] || "0";
  const frac = m[3] ?? "";
  const kept = (frac + "0".repeat(scale)).slice(0, scale);
  let v = BigInt(whole + kept);
  const next = frac.charCodeAt(scale) - 48; // first dropped digit
  if (frac.length > scale && next >= 5) v += 1n;
  return neg ? -v : v;
}

/** Integer division rounding half away from zero. */
export function divRound(n: bigint, d: bigint): bigint {
  if (d === 0n) throw new RangeError("division by zero");
  const neg = (n < 0n) !== (d < 0n);
  const an = n < 0n ? -n : n;
  const ad = d < 0n ? -d : d;
  const q = (an * 2n + ad) / (ad * 2n);
  return neg ? -q : q;
}

const pow10 = (n: number) => 10n ** BigInt(n);

export function currencyDigits(currency: string): number {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

export function formatMoney(minor: bigint, currency: string, locale?: string): string {
  const digits = currencyDigits(currency);
  const major = Number(minor) / 10 ** digits;
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(major);
  } catch {
    return `${currency} ${major.toFixed(digits)}`;
  }
}

// ---------------------------------------------------------------- totals

export interface LineTotal {
  id: string;
  /** quantity × unit price, rounded once to the currency's minor unit. */
  net: bigint;
  /** Share of the invoice discount allocated to this line. */
  discount: bigint;
  taxRate: string;
}

export interface TaxGroup {
  /** Rate as entered, normalised (e.g. "18", "8.875"). */
  rate: string;
  taxable: bigint;
  tax: bigint;
}

export interface Totals {
  lines: LineTotal[];
  subtotal: bigint;
  discount: bigint;
  taxes: TaxGroup[];
  tax: bigint;
  shipping: bigint;
  total: bigint;
  paid: bigint;
  balanceDue: bigint;
  /** Field-keyed problems, e.g. { "items.2.quantity": "…" }. Totals are zero while any exist. */
  errors: Record<string, string>;
}

const normaliseRate = (scaled: bigint) => (Number(scaled) / 1000).toString();

/**
 * Computes the invoice. Order: line nets → discount (allocated across lines in proportion,
 * remainders to the largest lines so the parts add up exactly) → tax per rate on the
 * discounted base → shipping (not taxed) → total → amount paid → balance due.
 */
export function computeTotals(inv: Invoice): Totals {
  const digits = currencyDigits(inv.currency);
  const errors: Record<string, string> = {};
  const field = <T>(key: string, f: () => T): T | null => {
    try {
      return f();
    } catch (e) {
      errors[key] = e instanceof Error ? e.message : String(e);
      return null;
    }
  };

  const lines: (LineTotal & { rateScaled: bigint })[] = [];
  inv.items.forEach((item, i) => {
    const qty = field(`items.${i}.quantity`, () => {
      const v = parseScaled(item.quantity, 4) ?? 0n;
      if (v < 0n) throw new InvoiceInputError("Quantity can't be negative");
      return v;
    });
    const price = field(`items.${i}.unitPrice`, () => {
      // 4 extra decimals so sub-cent unit prices (e.g. 0.0125 per unit) stay exact.
      const v = parseScaled(item.unitPrice, digits + 4) ?? 0n;
      if (v < 0n) throw new InvoiceInputError("Price can't be negative. Use a discount instead");
      return v;
    });
    const rate = field(`items.${i}.taxRate`, () => {
      const v = parseScaled(item.taxRate, 3) ?? 0n;
      if (v < 0n || v > 100_000n) throw new InvoiceInputError("Tax rate must be between 0 and 100%");
      return v;
    });
    if (qty === null || price === null || rate === null) return;
    lines.push({ id: item.id, net: divRound(qty * price, pow10(8)), discount: 0n, taxRate: normaliseRate(rate), rateScaled: rate });
  });

  const subtotal = lines.reduce((s, l) => s + l.net, 0n);

  const discount = field("discount", () => {
    if (inv.discount.type === "percent") {
      const pct = parseScaled(inv.discount.value, 3) ?? 0n;
      if (pct < 0n || pct > 100_000n) throw new InvoiceInputError("Discount must be between 0 and 100%");
      return divRound(subtotal * pct, 100_000n);
    }
    const amt = parseScaled(inv.discount.value, digits) ?? 0n;
    if (amt < 0n) throw new InvoiceInputError("Discount can't be negative");
    if (amt > subtotal) throw new InvoiceInputError("Discount is larger than the subtotal");
    return amt;
  }) ?? 0n;

  // Allocate the discount across lines (largest-remainder method).
  if (discount > 0n && subtotal > 0n) {
    let allocated = 0n;
    const rema: { i: number; r: bigint }[] = [];
    lines.forEach((l, i) => {
      const exact = l.net * discount;
      l.discount = exact / subtotal;
      allocated += l.discount;
      rema.push({ i, r: exact % subtotal });
    });
    rema.sort((a, b) => (b.r > a.r ? 1 : b.r < a.r ? -1 : a.i - b.i));
    for (let k = 0; allocated < discount; k++, allocated++) lines[rema[k % rema.length].i].discount += 1n;
  }

  const groups = new Map<bigint, TaxGroup>();
  for (const l of lines) {
    const g = groups.get(l.rateScaled) ?? { rate: l.taxRate, taxable: 0n, tax: 0n };
    g.taxable += l.net - l.discount;
    groups.set(l.rateScaled, g);
  }
  const taxes = [...groups.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([rate, g]) => ({ ...g, tax: divRound(g.taxable * rate, 100_000n) }))
    .filter((g) => g.taxable !== 0n || g.tax !== 0n);
  const tax = taxes.reduce((s, g) => s + g.tax, 0n);

  const shipping = field("shipping", () => {
    const v = parseScaled(inv.shipping, digits) ?? 0n;
    if (v < 0n) throw new InvoiceInputError("Shipping can't be negative");
    return v;
  }) ?? 0n;
  const paid = field("amountPaid", () => {
    const v = parseScaled(inv.amountPaid, digits) ?? 0n;
    if (v < 0n) throw new InvoiceInputError("Amount paid can't be negative");
    return v;
  }) ?? 0n;

  if (!/^[A-Z]{3}$/.test(inv.currency)) errors.currency = "Choose a currency";
  if (inv.issueDate && inv.dueDate && inv.dueDate < inv.issueDate) errors.dueDate = "Due date is before the issue date";

  if (Object.keys(errors).length) {
    return { lines: lines.map(strip), subtotal: 0n, discount: 0n, taxes: [], tax: 0n, shipping: 0n, total: 0n, paid: 0n, balanceDue: 0n, errors };
  }
  const total = subtotal - discount + tax + shipping;
  return { lines: lines.map(strip), subtotal, discount, taxes, tax, shipping, total, paid, balanceDue: total - paid, errors };
}

function strip(l: LineTotal & { rateScaled: bigint }): LineTotal {
  const { rateScaled: _drop, ...rest } = l;
  void _drop;
  return rest;
}

// ---------------------------------------------------------------- helpers

/** INV-0042 → INV-0043, 2026/9 → 2026/10, ABC → ABC-2. Keeps zero padding. */
export function nextInvoiceNumber(current: string): string {
  const m = /^(.*?)(\d+)(\D*)$/.exec(current.trim());
  if (!m) return current.trim() ? `${current.trim()}-2` : "INV-0001";
  const [, pre, num, post] = m;
  const next = (BigInt(num) + 1n).toString().padStart(num.length, "0");
  return `${pre}${next}${post}`;
}

/** Quotes a CSV cell and neutralises spreadsheet formulas in text (CSV injection). */
export function csvCell(value: string, text = true): string {
  let v = value;
  if (text && /^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[",\n\r]/.test(v) || v !== value ? `"${v.replace(/"/g, '""')}"` : v;
}

export function itemsCsv(inv: Invoice, totals: Totals): string {
  const digits = currencyDigits(inv.currency);
  const money = (m: bigint) => (Number(m) / 10 ** digits).toFixed(digits);
  const rows = [["Description", "Quantity", "Unit price", "Tax %", "Amount"].join(",")];
  inv.items.forEach((item, i) => {
    const line = totals.lines[i];
    rows.push([csvCell(item.description), csvCell(item.quantity), csvCell(item.unitPrice), csvCell(item.taxRate), line ? money(line.net) : ""].join(","));
  });
  return rows.join("\r\n") + "\r\n";
}

export type ImageKind = "png" | "jpeg" | "webp";

/** Identifies PNG, JPEG and WebP by their magic bytes. SVG is refused (it can carry script). */
export function detectImage(bytes: Uint8Array): ImageKind | null {
  const b = bytes;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "webp";
  return null;
}

export const MAX_LOGO_BYTES = 1024 * 1024;

const str = (v: unknown, max = 5000) => (typeof v === "string" ? v.slice(0, max) : "");
const party = (v: unknown): Party => {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { name: str(o.name, 300), address: str(o.address, 1000), email: str(o.email, 300), phone: str(o.phone, 100), taxId: str(o.taxId, 100) };
};

/**
 * Reads a saved invoice JSON file. Unknown fields are dropped, strings are length-limited,
 * and a logo is kept only if it is a data: URL whose bytes really are PNG, JPEG or WebP.
 */
export function parseInvoiceJson(json: string): Invoice {
  if (json.length > 5_000_000) throw new InvoiceInputError("This file is too large to be a saved invoice");
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new InvoiceInputError("This file is not valid JSON");
  }
  if (!raw || typeof raw !== "object" || (raw as { version?: unknown }).version !== 1) {
    throw new InvoiceInputError("This is not an invoice saved by this tool");
  }
  const o = raw as Record<string, unknown>;
  const base = emptyInvoice();
  const items = Array.isArray(o.items) ? o.items.slice(0, 500) : [];
  const d = (o.discount && typeof o.discount === "object" ? o.discount : {}) as Record<string, unknown>;
  const inv: Invoice = {
    version: 1,
    title: str(o.title, 60) || base.title,
    taxLabel: str(o.taxLabel, 40) || base.taxLabel,
    number: str(o.number, 100),
    issueDate: /^\d{4}-\d{2}-\d{2}$/.test(str(o.issueDate)) ? str(o.issueDate) : base.issueDate,
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(str(o.dueDate)) ? str(o.dueDate) : base.dueDate,
    currency: /^[A-Z]{3}$/.test(str(o.currency)) ? str(o.currency) : base.currency,
    seller: party(o.seller),
    client: party(o.client),
    items: items.map((it) => {
      const x = (it && typeof it === "object" ? it : {}) as Record<string, unknown>;
      return { id: newItemId(), description: str(x.description, 2000), quantity: str(x.quantity, 40), unitPrice: str(x.unitPrice, 40), taxRate: str(x.taxRate, 40) };
    }),
    discount: { type: d.type === "amount" ? "amount" : "percent", value: str(d.value, 40) },
    shipping: str(o.shipping, 40),
    amountPaid: str(o.amountPaid, 40),
    notes: str(o.notes, 5000),
    terms: str(o.terms, 5000),
  };
  if (!inv.items.length) inv.items = base.items;
  const logo = str(o.logo, 1_500_000);
  if (logo && isSafeLogoDataUrl(logo)) inv.logo = logo;
  return inv;
}

export function isSafeLogoDataUrl(url: string): boolean {
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(url);
  if (!m) return false;
  try {
    const bin = atob(m[2].slice(0, 32));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return detectImage(bytes) === m[1];
  } catch {
    return false;
  }
}
