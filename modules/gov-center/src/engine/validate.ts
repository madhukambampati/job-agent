import { FORMAT_LABEL, type DocFormat, type Requirement } from "./standards";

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

const kb = (n: number) => `${(n / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} KB`;
const exact = (n: number) => `${n.toLocaleString()} bytes`;
const fmt = (k: string) => (k in FORMAT_LABEL ? FORMAT_LABEL[k as DocFormat] : k.toUpperCase());

/** Checks a file against each stated requirement. Requirements that aren't set aren't checked. */
export function validate(r: Requirement, f: FileFacts): Check[] {
  const out: Check[] = [];
  const add = (id: string, label: string, status: CheckStatus, detail: string) => out.push({ id, label, status, detail });

  if (r.formats?.length) {
    const ok = r.formats.includes(f.kind as DocFormat);
    add("format", "File type", ok ? "pass" : "fail", `${fmt(f.kind)}${ok ? "" : `; needs ${r.formats.map(fmt).join(", ")}`}`);
  }
  if (r.minBytes !== undefined || r.maxBytes !== undefined) {
    const lo = r.minBytes === undefined || f.bytes >= r.minBytes;
    const hi = r.maxBytes === undefined || f.bytes <= r.maxBytes;
    const range = r.minBytes !== undefined && r.maxBytes !== undefined ? `between ${exact(r.minBytes)} and ${exact(r.maxBytes)}` : r.minBytes !== undefined ? `at least ${exact(r.minBytes)}` : `at most ${exact(r.maxBytes!)}`;
    add("size", "File size", lo && hi ? "pass" : "fail", `${kb(f.bytes)} (${exact(f.bytes)}); needs ${range}`);
  }
  const needsPixels = [r.widthPx, r.heightPx, r.minWidthPx, r.minHeightPx, r.maxWidthPx, r.maxHeightPx, r.aspect, r.aspectRange].some((v) => v !== undefined);
  if (needsPixels) {
    if (f.width === null || f.height === null) add("pixels", "Dimensions", "unknown", "The pixel size couldn't be read from this file.");
    else {
      const w = f.width, h = f.height, msgs: string[] = [];
      if (r.widthPx !== undefined && w !== r.widthPx) msgs.push(`width must be ${r.widthPx}`);
      if (r.heightPx !== undefined && h !== r.heightPx) msgs.push(`height must be ${r.heightPx}`);
      if (r.minWidthPx !== undefined && w < r.minWidthPx) msgs.push(`width must be at least ${r.minWidthPx}`);
      if (r.minHeightPx !== undefined && h < r.minHeightPx) msgs.push(`height must be at least ${r.minHeightPx}`);
      if (r.maxWidthPx !== undefined && w > r.maxWidthPx) msgs.push(`width must be at most ${r.maxWidthPx}`);
      if (r.maxHeightPx !== undefined && h > r.maxHeightPx) msgs.push(`height must be at most ${r.maxHeightPx}`);
      if (r.aspect && Math.abs(w / h / (r.aspect[0] / r.aspect[1]) - 1) > 0.01) msgs.push(`shape must be ${r.aspect[0]} : ${r.aspect[1]} (width : height)`);
      if (r.aspectRange) {
        const [[a, b], [c, d]] = r.aspectRange;
        if (w / h < (a / b) * 0.99 || w / h > (c / d) * 1.01) msgs.push(`shape must be between ${a} : ${b} and ${c} : ${d} (width : height)`);
      }
      add("pixels", "Dimensions", msgs.length ? "fail" : "pass", `${w} × ${h} pixels${msgs.length ? `; ${msgs.join(", ")}` : ""}`);
    }
  }
  if (r.dpi !== undefined) {
    if (f.dpi === null) add("dpi", "Resolution (DPI)", "unknown", `No DPI is stored in the file; needs ${r.dpi}`);
    else add("dpi", "Resolution (DPI)", Math.round(f.dpi) === r.dpi ? "pass" : "fail", `${Math.round(f.dpi)} DPI; needs ${r.dpi}`);
  }
  if (r.maxPages !== undefined) {
    if (f.pages === null) add("pages", "Pages", f.kind === "pdf" ? "unknown" : "pass", f.kind === "pdf" ? "The page count couldn't be read." : "1 page (an image)");
    else add("pages", "Pages", f.pages <= r.maxPages ? "pass" : "fail", `${f.pages} page${f.pages === 1 ? "" : "s"}; at most ${r.maxPages}`);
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
export function parseCustom(c: CustomInput): { requirement: Requirement; errors: Partial<Record<keyof CustomInput, string>> } {
  const errors: Partial<Record<keyof CustomInput, string>> = {};
  const num = (k: keyof CustomInput, opts: { int?: boolean; min?: number; max?: number } = {}) => {
    const s = String(c[k]).trim();
    if (!s) return undefined;
    const n = Number(s);
    if (!Number.isFinite(n) || (opts.int && !Number.isInteger(n)) || n < (opts.min ?? 0) || n > (opts.max ?? 1e9)) {
      errors[k] = opts.int ? "Enter a whole number." : "Enter a number.";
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
  if (r.minBytes !== undefined && r.maxBytes !== undefined && r.minBytes >= r.maxBytes) errors.minKb = "The minimum must be smaller than the maximum.";
  for (const k of Object.keys(r) as (keyof Requirement)[]) if (r[k] === undefined) delete r[k];
  return { requirement: r, errors };
}

/** Plain-language list of a requirement, for display. */
export function describeRequirement(r: Requirement): string[] {
  const out: string[] = [];
  if (r.formats?.length) out.push(`File type: ${r.formats.map(fmt).join(", ")}`);
  if (r.minBytes !== undefined || r.maxBytes !== undefined) out.push(`File size: ${r.minBytes !== undefined ? `at least ${exact(r.minBytes)}` : ""}${r.minBytes !== undefined && r.maxBytes !== undefined ? " and " : ""}${r.maxBytes !== undefined ? `at most ${exact(r.maxBytes)}` : ""}`);
  if (r.widthPx || r.heightPx) out.push(`Exactly ${r.widthPx ?? "any"} × ${r.heightPx ?? "any"} pixels`);
  if (r.minWidthPx || r.minHeightPx) out.push(`At least ${r.minWidthPx ?? "any"} × ${r.minHeightPx ?? "any"} pixels`);
  if (r.aspect) out.push(`Shape ${r.aspect[0]} : ${r.aspect[1]} (width : height)`);
  if (r.aspectRange) out.push(`Shape between ${r.aspectRange[0].join(" : ")} and ${r.aspectRange[1].join(" : ")} (width : height)`);
  if (r.dpi) out.push(`${r.dpi} DPI`);
  if (r.maxPages) out.push(`At most ${r.maxPages} page${r.maxPages === 1 ? "" : "s"}`);
  return out;
}
