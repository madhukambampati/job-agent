import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../../", import.meta.url);
const rows = JSON.parse(await readFile(new URL("scripts/i18n/tool-phrases.json", root), "utf8"));
const locales = ["te", "hi", "es", "ar"], seen = new Set();
const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(",");
for (const row of rows) {
  if (row.length !== 5 || row.some(s => typeof s !== "string" || !s.trim()) || seen.has(row[0])) throw new Error(`Invalid or duplicate source phrase: ${row[0]}`);
  seen.add(row[0]);
  for (const value of row.slice(1)) if (placeholders(value) !== placeholders(row[0])) throw new Error(`Placeholder mismatch: ${row[0]}`);
}
for (const [i, locale] of locales.entries()) {
  const path = new URL(`apps/web/src/i18n/content/${locale}.json`, root);
  const expected = JSON.stringify(Object.fromEntries(rows.map(row => [row[0], row[i + 1]])), null, 2) + "\n";
  if (process.argv.includes("--check")) {
    if (await readFile(path, "utf8") !== expected) throw new Error(`Regenerate ${fileURLToPath(path)}`);
  } else await writeFile(path, expected);
}
console.log(`${rows.length} source phrases × ${locales.length} locales; placeholders and generated catalogues ${process.argv.includes("--check") ? "verified" : "written"}. Native-language review remains pending.`);
