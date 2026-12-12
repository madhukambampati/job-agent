import { degrees, type PDFDocument } from "@cantoo/pdf-lib";
import { rotationOf, shownSize, toPageSpace } from "./more";

export interface Placement { x: number; y: number; width: number; height: number }
export const bound = (v: number, max: number) => Math.min(max, Math.max(0, v));

/** Fractions of the displayed page, top left origin. Keep every pixel on the page. */
export function fitMark(pageRatio: number, markRatio: number, centreX: number, centreY: number, fraction: number): Placement {
  if (![pageRatio, markRatio, centreX, centreY, fraction].every(Number.isFinite) || Math.min(pageRatio, markRatio, fraction) <= 0) throw new RangeError();
  const width = Math.min(1, fraction, markRatio / pageRatio);
  const height = Math.min(1, width * pageRatio / markRatio);
  return { width, height, x: bound(centreX - width / 2, 1 - width), y: bound(centreY - height / 2, 1 - height) };
}

/** Place a PNG on an existing page, preserving its underlying PDF content. */
export async function addMark(doc: PDFDocument, pageIndex: number, bytes: Uint8Array, box: Placement) {
  if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= doc.getPageCount()) throw new RangeError();
  const page = doc.getPage(pageIndex);
  const [w, h] = shownSize(page);
  const { x, y, width, height } = box;
  if (![x,y,width,height,w,h].every(Number.isFinite) || Math.min(x,y) < 0 || Math.min(width,height,w,h) <= 0 ||
    x + width > 1.000001 || y + height > 1.000001 || rotationOf(page) % 90 !== 0) throw new RangeError();
  const [left, bottom] = toPageSpace(page, x * w, (1 - y - height) * h);
  const image = await doc.embedPng(bytes);
  page.drawImage(image, { x: left, y: bottom, width: width * w, height: height * h, rotate: degrees(rotationOf(page)) });
}
