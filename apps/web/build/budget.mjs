// Size budgets for the built site (Phase 17, D-117). Run after `vite build`: node build/budget.mjs
// Sizes are gzip level 9, close to what a static host sends. Raise a budget only on purpose, and
// record why in docs/platform/DECISIONS.md.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const KB = 1024;
const BUDGETS = {
  // Everything index.html loads before the first page can show: entry script, stylesheet, preloaded font.
  firstLoad: 235 * KB,
  entryScript: 205 * KB,
  stylesheet: 24 * KB,
  // Any one script loaded later. The PDF reader's worker is larger and listed below.
  lazyScript: 260 * KB,
};
const LARGE_ALLOWED = [/^pdf\.worker\.min-.*\.mjs$/];

const dist = path.resolve(import.meta.dirname, "../dist");
const gz = (file) => zlib.gzipSync(fs.readFileSync(file), { level: 9 }).length;
const html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
const first = [...html.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|css|woff2))"/g)].map((m) => m[1]);
const entry = first.find((u) => u.endsWith(".js"));
const css = first.find((u) => u.endsWith(".css"));

const failures = [];
const check = (label, size, limit, unit = KB) => {
  const line = `${label}: ${(size / unit).toFixed(1)} KB (budget ${(limit / unit).toFixed(0)} KB)`;
  console.log(`${size > limit ? "OVER" : "ok  "} ${line}`);
  if (size > limit) failures.push(line);
};

check("first load", first.reduce((n, u) => n + gz(path.join(dist, u)), 0), BUDGETS.firstLoad);
check(`entry script ${entry}`, gz(path.join(dist, entry)), BUDGETS.entryScript);
check(`stylesheet ${css}`, gz(path.join(dist, css)), BUDGETS.stylesheet);

// Splitting a gzip budget across files can still leave a large chunk to parse.
// Enforce Vite's 500 decimal kB limit on the actual emitted JS, including preloads.
const scripts = fs.readdirSync(path.join(dist, "assets"))
  .filter((f) => /\.m?js$/.test(f) && !LARGE_ALLOWED.some((re) => re.test(f)));
const largest = scripts.map(f => ({ file: f, bytes: fs.statSync(path.join(dist, "assets", f)).size }))
  .sort((a, b) => b.bytes - a.bytes)[0];
check(`largest minified script ${largest.file}`, largest.bytes, 500_000, 1000);

const lazy = scripts
  .filter(f => !first.includes(`/assets/${f}`))
  .map((f) => [f, gz(path.join(dist, "assets", f))])
  .sort((a, b) => b[1] - a[1]);
check(`largest later script ${lazy[0][0]}`, lazy[0][1], BUDGETS.lazyScript);

if (failures.length) {
  console.error(`\n${failures.length} budget(s) exceeded.`);
  process.exit(1);
}
