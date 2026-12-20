import { csvToJson, type Delimiter } from "./engine/csv";
import { hash, HASHES } from "./engine/crypto";
import type { Spec } from "./specs";

export const csvResult: Spec["run"] = ({ text }, o) => {
  const rows = csvToJson(text, { delimiter: o.delimiter as Delimiter, header: !!o.header, types: !!o.types });
  if (!rows.length && o.header) return { error: "No data rows. Add a row or turn off “First row is column names” to convert a single row." };
  const headers = o.header ? "Duplicate names get suffixes. Extra fields use column numbers. Short rows are padded. " : "";
  const values = o.types ? "Empty cells become null." : "Values kept as text.";
  return { text: JSON.stringify(rows, null, 2), note: rows.length + " row(s). " + headers + values };
};

/** Compare locally against the already calculated rows as the user edits.
 * A prefix may also be a complete digest for a different algorithm. Never
 * infer the origin or safety of the file from this user-supplied value.
 */
export function checksumNote(rows: [string, string][], expected: string, fallback?: string): string | undefined {
  if (!expected.trim()) return fallback;
  const prefix = /^(sha-?\d+|md5)[:\s]+/i.exec(expected.trim());
  const algorithm = prefix?.[1]?.replace("-", "").toLowerCase();
  const want = expected.trim().slice(prefix?.[0].length ?? 0).toLowerCase();
  const candidates = rows.filter(([a]) => !algorithm || a.replace("-", "").toLowerCase() === algorithm);
  if (!candidates.length || /[^0-9a-f]/.test(want)) return "Enter a hexadecimal checksum for one of the listed algorithms.";
  const matching = candidates.find(([, digest]) => digest === want);
  if (matching) return `✓ Matches the expected ${matching[0]} checksum. Confirm that the expected value came from a trusted source.`;
  const complete = candidates.find(([, digest]) => digest.length === want.length);
  if (complete) return `Doesn't match the ${complete[0]} checksum. If you are entering a longer checksum, keep typing.`;
  return `Enter a complete checksum (${candidates.map(([, digest]) => digest.length).join(", ")} hexadecimal characters).`;
}

export const checksumResult: Spec["run"] = async ({ bytes, name }, o) => {
  if (!bytes) return {};
  const rows: [string, string][] = [];
  for (const a of HASHES) rows.push([a, await hash(a, bytes)]);
  const info = `${name || "Selected file"} · ${bytes.length.toLocaleString("en")} bytes. The file is read on this device and never uploaded.`;
  return { rows, note: checksumNote(rows, String(o.expected ?? ""), info) };
};
