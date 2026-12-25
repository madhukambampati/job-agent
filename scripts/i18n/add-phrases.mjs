// Adds "English|Telugu|Hindi|Spanish|Arabic" lines from a file to tool-phrases.json, skipping known phrases.
import { readFileSync, writeFileSync } from "node:fs";
const path = new URL("tool-phrases.json", import.meta.url), text = readFileSync(path, "utf8");
const known = new Set(JSON.parse(text).map(r => r[0]));
const rows = readFileSync(process.argv[2], "utf8").split("\n").filter(Boolean).map(l => l.split("|"));
for (const r of rows) if (r.length !== 5) throw new Error(`Needs 5 parts: ${r[0]}`);
const fresh = rows.filter(r => !known.has(r[0]) && known.add(r[0]));
if (fresh.length) writeFileSync(path, `${text.trimEnd().slice(0, -1).trimEnd()},\n${fresh.map(r => `  ${JSON.stringify(r)}`).join(",\n")}\n]\n`);
console.log(`${fresh.length} added, ${rows.length - fresh.length} already known`);
