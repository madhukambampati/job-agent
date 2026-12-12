import { encode } from "uqr";

export const maxBytes = 1024;

/** Fixed quiet zone. Neither output includes user input as markup, a link or metadata. */
export function matrix(text: string) {
  const bytes = new TextEncoder().encode(text);
  if (!text.trim() || bytes.length > maxBytes) throw new RangeError("invalid QR payload");
  return encode(Array.from(bytes), { ecc: "M", border: 4 }).data;
}

export function vector(rows: boolean[][]) {
  const n = rows.length;
  const path = rows.map((row, y) => row.map((dark, x) => dark ? "M" + x + " " + y + "h1v1h-1z" : "").join("")).join("");
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 ' + n + " " + n + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path fill="black" d="' + path + '"/></svg>';
}
