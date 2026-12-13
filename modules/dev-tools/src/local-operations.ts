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

export const checksumResult: Spec["run"] = async ({ bytes, name }, o) => {
      if (!bytes) return {};
      const rows: [string, string][] = [];
      let match: string | null = null;
      const want = String(o.expected ?? "").trim().toLowerCase().replace(/^(sha\d+|md5)[:\s]+/, "");
      for (const a of HASHES) { const h = await hash(a, bytes); rows.push([a, h]); if (want && h === want) match = a; }
      return { rows, note: want ? (match ? `✓ Matches the expected ${match} checksum: the file is the one published.` : "✗ Doesn't match any of these checksums. The file may be damaged, a different version, or tampered with.") : `${name || "Selected file"} · ${bytes.length.toLocaleString("en")} bytes. The file is read on this device and never uploaded.` };
    };
