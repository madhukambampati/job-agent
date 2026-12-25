import JsBarcode from "jsbarcode";

export type Format = "CODE128" | "EAN13" | "ISBN" | "EAN8" | "UPC" | "ITF14" | "CODE39" | "CODE93" | "codabar";

export const FORMATS: { id: Format; name: string; hint: string; sample: string }[] = [
  { id: "CODE128", name: "Code 128 (any text)", hint: "English letters, digits and symbols, up to 80 characters.", sample: "ABC-1234" },
  { id: "EAN13", name: "EAN-13 (shop products)", hint: "12 or 13 digits. The last digit is a check digit; leave it out and it is added.", sample: "590123412345" },
  { id: "ISBN", name: "ISBN (books)", hint: "An ISBN-13 or ISBN-10, with or without hyphens.", sample: "978-3-16-148410-0" },
  { id: "EAN8", name: "EAN-8 (small products)", hint: "7 or 8 digits. The last is a check digit.", sample: "9638507" },
  { id: "UPC", name: "UPC-A (US and Canada)", hint: "11 or 12 digits. The last is a check digit.", sample: "03600029145" },
  { id: "ITF14", name: "ITF-14 (cartons)", hint: "13 or 14 digits. The last is a check digit.", sample: "1540014128876" },
  { id: "CODE39", name: "Code 39", hint: "Capital letters, digits, spaces and - . $ / + %, up to 40 characters.", sample: "ITEM 42" },
  { id: "CODE93", name: "Code 93", hint: "Capital letters, digits, spaces and - . $ / + %, up to 60 characters.", sample: "ITEM-93" },
  { id: "codabar", name: "Codabar (libraries, blood banks)", hint: "Digits and - $ : / . +, optionally starting and ending with A, B, C or D.", sample: "A40156B" },
];

export class BarcodeError extends Error {}

const DIGITS: Partial<Record<Format, number>> = { EAN13: 13, EAN8: 8, UPC: 12, ITF14: 14 };

/** GS1 check digit: weights 3 and 1 alternate from the right. */
export function checkDigit(body: string): string {
  let sum = 0;
  for (let i = body.length - 1, w = 3; i >= 0; i--, w = 4 - w) sum += Number(body[i]) * w;
  return String((10 - sum % 10) % 10);
}

/** Cleans and checks a value, adding a missing check digit. Throws BarcodeError with a plain reason. */
export function normalise(raw: string, format: Format): string {
  const s = raw.trim();
  if (!s) throw new BarcodeError("Enter a value.");
  if (format === "ISBN") {
    const n = s.replace(/^ISBN(-1[03])?:?\s*/i, "").replace(/[\s-]/g, "").toUpperCase();
    if (/^\d{9}[\dX]$/.test(n)) {
      const sum = [...n].reduce((t, c, i) => t + (c === "X" ? 10 : Number(c)) * (10 - i), 0);
      if (sum % 11) throw new BarcodeError("This ISBN-10 has a mistake: its check digit doesn't match.");
      const body = "978" + n.slice(0, 9);
      return body + checkDigit(body);
    }
    if (!/^97[89]\d{10}$/.test(n)) throw new BarcodeError("An ISBN has 13 digits starting with 978 or 979, or 10 characters.");
    if (checkDigit(n.slice(0, 12)) !== n[12]) throw new BarcodeError("This ISBN has a mistake: its check digit doesn't match.");
    return n;
  }
  const len = DIGITS[format];
  if (len) {
    const n = s.replace(/[\s-]/g, "");
    if (!/^\d+$/.test(n) || (n.length !== len && n.length !== len - 1)) throw new BarcodeError(`Use ${len - 1} or ${len} digits.`);
    const body = n.slice(0, len - 1), check = checkDigit(body);
    if (n.length === len && n[len - 1] !== check) throw new BarcodeError(`The last digit should be ${check}. Check the number for a typing mistake.`);
    return body + check;
  }
  if (format === "CODE128") {
    if (!/^[ -~]+$/.test(s)) throw new BarcodeError("Code 128 can hold English letters, digits and symbols only. Use a QR code for other languages.");
    if (s.length > 80) throw new BarcodeError("Use 80 characters or fewer. A QR code holds more.");
    return s;
  }
  if (format === "codabar") {
    const n = s.toUpperCase();
    if (!/^[A-D]?[0-9\-$:.+/]+[A-D]?$/.test(n) || /^[A-D]/.test(n) !== /[A-D]$/.test(n)) throw new BarcodeError("Use digits and - $ : / . +. If you add a start letter (A to D), add a stop letter too.");
    if (n.length > 40) throw new BarcodeError("Use 40 characters or fewer.");
    return /^[A-D]/.test(n) ? n : `A${n}A`;
  }
  const n = s.toUpperCase(), max = format === "CODE39" ? 40 : 60;
  if (!/^[0-9A-Z\-. $/+%]+$/.test(n)) throw new BarcodeError("Use A to Z, 0 to 9, spaces and - . $ / + % only.");
  if (n.length > max) throw new BarcodeError(`Use ${max} characters or fewer.`);
  return n;
}

/** The bars, one character per module: "1" is black. */
export function bars(value: string, format: Format): string {
  const out: { encodings?: { data: string }[] } = {};
  let ok = true;
  JsBarcode(out, value, { format: format === "ISBN" ? "EAN13" : format, displayValue: false, flat: true, valid: v => { ok = v; } });
  const data = out.encodings?.map(e => e.data).join("") ?? "";
  if (!ok || !/^[01]+$/.test(data)) throw new BarcodeError("This value can't be written in this barcode type.");
  return data;
}

export interface Options { /** Pixels per module (the thinnest bar). */ scale: number; /** Bar height in modules. */ height: number; label: boolean }
export interface Barcode { value: string; text: string; bars: string; width: number; height: number; svg: string; options: Options }

/** White margin each side, in modules. The widest any of these formats needs is 11 (EAN-13). */
const QUIET = 11, TEXT = 12, TOP = 4;
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export function barcode(raw: string, format: Format, options: Options): Barcode {
  const value = normalise(raw, format), data = bars(value, format);
  const w = data.length + QUIET * 2, h = TOP + options.height + (options.label ? TEXT : TOP);
  const path = [...data.matchAll(/1+/g)].map(m => `M${QUIET + m.index} ${TOP}h${m[0].length}v${options.height}h-${m[0].length}z`).join("");
  const text = format === "ISBN" ? "ISBN " + value : value;
  const size = fit(text, w);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * options.scale}" height="${h * options.scale}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}"/>${options.label ? `<text xml:space="preserve" x="${w / 2}" y="${TOP + options.height + 9}" font-family="monospace" font-size="${size}" text-anchor="middle">${esc(text)}</text>` : ""}</svg>`;
  return { value, text, bars: data, width: w * options.scale, height: h * options.scale, svg, options };
}

/** Text size, in modules, that keeps the label inside the picture. */
export const fit = (text: string, width: number) => Math.min(9, Math.floor((width - 6) / (text.length * 0.62) * 100) / 100);

export function draw(b: Barcode, canvas: HTMLCanvasElement): void {
  const { scale, height, label } = b.options;
  canvas.width = b.width; canvas.height = b.height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, b.width, b.height);
  ctx.fillStyle = "#000";
  for (const m of b.bars.matchAll(/1+/g)) ctx.fillRect((QUIET + m.index) * scale, TOP * scale, m[0].length * scale, height * scale);
  if (label) {
    ctx.font = `${fit(b.text, b.width / scale) * scale}px monospace`;
    ctx.textAlign = "center";
    ctx.fillText(b.text, b.width / 2, (TOP + height + 9) * scale, b.width - 4 * scale);
  }
}

/** A safe, readable file name for a value. */
export const fileName = (value: string) => `barcode-${value.replace(/[^\w.-]+/g, "_").slice(0, 60)}`;
