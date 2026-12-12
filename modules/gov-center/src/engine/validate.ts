import { FORMAT_LABEL, type DocFormat, type Requirement } from "./standards";
import { formatMessage } from "@platform/i18n";

export type GovText = (source: string, vars?: Record<string, string | number>) => string;
const english: GovText = (source, vars) => formatMessage(source, "en", vars);

/** What is known about a file. Unknown values are null. */
export interface FileFacts {
  /** Detected from the content, not the name. */
  kind: string;
  bytes: number;
  width: number | null;
  height: number | null;
  dpi: number | null;
  pages: number | null;
}

export type CheckStatus = "pass" | "fail" | "unknown";

export interface Check {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

const fmt = (k: string) => (k in FORMAT_LABEL ? FORMAT_LABEL[k as DocFormat] : k.toUpperCase());

/** Checks a file against each stated requirement. Requirements that aren't set aren't checked. */
export function validate(r: Requirement, f: FileFacts, tx: GovText = english): Check[] {
  const exact = (n: number) => tx("{count} bytes", { count: n });
  const kb = (n: number) => tx("{count} KB", { count: Math.round(n / 100) / 10 });
  const out: Check[] = [];
  const add = (id: string, label: string, status: CheckStatus, detail: string) => out.push({ id, label: tx(label), status, detail });

  if (r.formats?.length) {
    const ok = r.formats.includes(f.kind as DocFormat);
    add("format", "File type", ok ? "pass" : "fail", ok ? fmt(f.kind) : tx("{actual}; needs {required}", { actual: fmt(f.kind), required: r.formats.map(fmt).join(", ") }));
  }
  if (r.minBytes !== undefined || r.maxBytes !== undefined) {
    const lo = r.minBytes === undefined || f.bytes >= r.minBytes;
    const hi = r.maxBytes === undefined || f.bytes <= r.maxBytes;
    const range = r.minBytes !== undefined && r.maxBytes !== undefined ? tx("between {min} and {max}", { min: exact(r.minBytes), max: exact(r.maxBytes) }) : r.minBytes !== undefined ? tx("at least {min}", { min: exact(r.minBytes) }) : tx("at most {max}", { max: exact(r.maxBytes!) });
    add("size", "File size", lo && hi ? "pass" : "fail", tx("{size} ({bytes}); needs {range}", { size: kb(f.bytes), bytes: exact(f.bytes), range }));
  }
  const needsPixels = [r.widthPx, r.heightPx, r.minWidthPx, r.minHeightPx, r.maxWidthPx, r.maxHeightPx, r.aspect, r.aspectRange].some((v) => v !== undefined);
  if (needsPixels) {
    if (f.width === null || f.height === null) add("pixels", "Dimensions", "unknown", tx("The pixel size couldn't be read from this file."));
    else {
      const w = f.width, h = f.height, msgs: string[] = [];
      if (r.widthPx !== undefined && w !== r.widthPx) msgs.push(tx("width must be {value}", { value: r.widthPx }));
      if (r.heightPx !== undefined && h !== r.heightPx) msgs.push(tx("height must be {value}", { value: r.heightPx }));
      if (r.minWidthPx !== undefined && w < r.minWidthPx) msgs.push(tx("width must be at least {value}", { value: r.minWidthPx }));
      if (r.minHeightPx !== undefined && h < r.minHeightPx) msgs.push(tx("height must be at least {value}", { value: r.minHeightPx }));
      if (r.maxWidthPx !== undefined && w > r.maxWidthPx) msgs.push(tx("width must be at most {value}", { value: r.maxWidthPx }));
      if (r.maxHeightPx !== undefined && h > r.maxHeightPx) msgs.push(tx("height must be at most {value}", { value: r.maxHeightPx }));
      if (r.aspect && Math.abs(w / h / (r.aspect[0] / r.aspect[1]) - 1) > 0.01) msgs.push(tx("shape must be {width} : {height} (width : height)", { width: r.aspect[0], height: r.aspect[1] }));
      if (r.aspectRange) {
        const [[a, b], [c, d]] = r.aspectRange;
        if (w / h < (a / b) * 0.99 || w / h > (c / d) * 1.01) msgs.push(tx("shape must be between {a} : {b} and {c} : {d} (width : height)", { a, b, c, d }));
      }
      add("pixels", "Dimensions", msgs.length ? "fail" : "pass", `${tx("{width} × {height} pixels", { width: w, height: h })}${msgs.length ? `; ${msgs.join(", ")}` : ""}`);
    }
  }
  if (r.dpi !== undefined) {
    if (f.dpi === null) add("dpi", "Resolution (DPI)", "unknown", tx("No DPI is stored in the file; needs {required}", { required: r.dpi }));
    else add("dpi", "Resolution (DPI)", Math.round(f.dpi) === r.dpi ? "pass" : "fail", tx("{actual} DPI; needs {required}", { actual: Math.round(f.dpi), required: r.dpi }));
  }
  if (r.maxPages !== undefined) {
    if (f.pages === null) add("pages", "Pages", f.kind === "pdf" ? "unknown" : "pass", tx(f.kind === "pdf" ? "The page count couldn't be read." : "1 page (an image)"));
    else add("pages", "Pages", f.pages <= r.maxPages ? "pass" : "fail", tx(f.pages === 1 ? "{actual} page; at most {max}" : "{actual} pages; at most {max}", { actual: f.pages, max: r.maxPages }));
  }
  return out;
}

export const summary = (checks: Check[]): CheckStatus => (checks.some((c) => c.status === "fail") ? "fail" : checks.some((c) => c.status === "unknown") ? "unknown" : "pass");

// ---------------------------------------------------------------------------------------------
// Custom requirements typed in by the user (from their own notification or form).

export interface CustomInput {
  name: string;
  formats: DocFormat[];
  minKb: string;
  maxKb: string;
  widthPx: string;
  heightPx: string;
  minWidthPx: string;
  minHeightPx: string;
  dpi: string;
  maxPages: string;
}

export const EMPTY_CUSTOM: CustomInput = { name: "", formats: [], minKb: "", maxKb: "", widthPx: "", heightPx: "", minWidthPx: "", minHeightPx: "", dpi: "", maxPages: "" };

/** Turns form fields into a requirement, with an error per field that doesn't make sense. */
export function parseCustom(c: CustomInput, tx: GovText = english): { requirement: Requirement; errors: Partial<Record<keyof CustomInput, string>> } {
  const errors: Partial<Record<keyof CustomInput, string>> = {};
  const num = (k: keyof CustomInput, opts: { int?: boolean; min?: number; max?: number } = {}) => {
    const s = String(c[k]).trim();
    if (!s) return undefined;
    const n = Number(s);
    if (!Number.isFinite(n) || (opts.int && !Number.isInteger(n)) || n < (opts.min ?? 0) || n > (opts.max ?? 1e9)) {
      errors[k] = opts.int ? tx("Enter a whole number from {min} to {max}.", { min: opts.min ?? 0, max: opts.max ?? 1e9 }) : tx("Enter a number.");
      return undefined;
    }
    return n;
  };
  const minKb = num("minKb", { max: 1e6 }), maxKb = num("maxKb", { min: 0.001, max: 1e6 });
  const px = { int: true, min: 1, max: 100_000 };
  const r: Requirement = {
    formats: c.formats.length ? c.formats : undefined,
    // Same counting as the compressors (D-033): maximum 1 KB = 1000 bytes, minimum 1 KB = 1024 bytes.
    minBytes: minKb !== undefined ? Math.ceil(minKb * 1024) : undefined,
    maxBytes: maxKb !== undefined ? Math.floor(maxKb * 1000) : undefined,
    widthPx: num("widthPx", px),
    heightPx: num("heightPx", px),
    minWidthPx: num("minWidthPx", px),
    minHeightPx: num("minHeightPx", px),
    dpi: num("dpi", { int: true, min: 1, max: 10_000 }),
    maxPages: num("maxPages", { int: true, min: 1, max: 10_000 }),
  };
  if (r.minBytes !== undefined && r.maxBytes !== undefined && r.minBytes >= r.maxBytes) errors.minKb = tx("The minimum must be smaller than the maximum.");
  for (const k of Object.keys(r) as (keyof Requirement)[]) if (r[k] === undefined) delete r[k];
  return { requirement: r, errors };
}

/** Plain-language list of a requirement, for display. */
export function describeRequirement(r: Requirement, tx: GovText = english): string[] {
  const exact = (n: number) => tx("{count} bytes", { count: n });
  const out: string[] = [];
  if (r.formats?.length) out.push(tx("File type: {formats}", { formats: r.formats.map(fmt).join(", ") }));
  if (r.minBytes !== undefined || r.maxBytes !== undefined) {
    const min = r.minBytes === undefined ? "" : tx("at least {min}", { min: exact(r.minBytes) }), max = r.maxBytes === undefined ? "" : tx("at most {max}", { max: exact(r.maxBytes) });
    out.push(tx("File size: {range}", { range: min && max ? tx("{min} and {max}", { min, max }) : min || max }));
  }
  if (r.widthPx || r.heightPx) out.push(tx("Exactly {width} × {height} pixels", { width: r.widthPx ?? tx("any"), height: r.heightPx ?? tx("any") }));
  if (r.minWidthPx || r.minHeightPx) out.push(tx("At least {width} × {height} pixels", { width: r.minWidthPx ?? tx("any"), height: r.minHeightPx ?? tx("any") }));
  if (r.aspect) out.push(tx("Shape {width} : {height} (width : height)", { width: r.aspect[0], height: r.aspect[1] }));
  if (r.aspectRange) out.push(tx("Shape between {a} : {b} and {c} : {d} (width : height)", { a: r.aspectRange[0][0], b: r.aspectRange[0][1], c: r.aspectRange[1][0], d: r.aspectRange[1][1] }));
  if (r.dpi) out.push(tx("{dpi} DPI", { dpi: r.dpi }));
  if (r.maxPages) out.push(tx(r.maxPages === 1 ? "At most {pages} page" : "At most {pages} pages", { pages: r.maxPages }));
  return out;
}
