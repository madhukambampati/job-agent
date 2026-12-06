/**
 * Release build. Run with Bun from apps/mcp-server:
 *
 *   bun scripts/build.ts          the Node bundle and a binary for this computer
 *   bun scripts/build.ts --all    also binaries for the other platforms (downloads Bun runtimes)
 *
 * Writes to dist/: toolkit-mcp.mjs (runs on Node 22+ or Bun), toolkit-mcp-<platform>[.exe],
 * THIRD_PARTY_NOTICES.txt (licences of everything bundled) and SHA256SUMS.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const dist = join(root, "dist");
const bun = process.execPath;
const TARGETS = ["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64", "windows-x64"];
const host = `${process.platform === "win32" ? "windows" : process.platform}-${process.arch}`;
const targets = process.argv.includes("--all") ? TARGETS : [host];

function run(args: string[]) {
  const r = spawnSync(bun, args, { cwd: root, stdio: ["ignore", "inherit", "inherit"] });
  if (r.status !== 0) throw new Error(`bun ${args.join(" ")} failed`);
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

// 1. The portable bundle, with a metafile listing every module that went in.
run(["build", "src/main.ts", "--target=node", "--minify", "--metafile=dist/meta.json", "--outfile", "dist/toolkit-mcp.mjs"]);
const mjs = join(dist, "toolkit-mcp.mjs");
writeFileSync(mjs, "#!/usr/bin/env node\n" + readFileSync(mjs, "utf8").replace(/^#!.*\n/, ""));

// 2. Licences of the bundled packages, found from the metafile.
const meta = JSON.parse(readFileSync(join(dist, "meta.json"), "utf8")) as { inputs: Record<string, unknown> };
const pkgDirs = new Map<string, string>();
for (const input of Object.keys(meta.inputs)) {
  const m = /^(.*node_modules\/((?:@[^/]+\/)?[^/]+))\//.exec(input);
  if (m) pkgDirs.set(m[2]!, resolve(root, m[1]!));
}
const notices: string[] = [
  "toolkit-mcp bundles the following open-source packages. Their licences follow.",
  "",
  "The standalone binaries also contain the Bun runtime (MIT licence, https://github.com/oven-sh/bun),",
  "which includes JavaScriptCore from WebKit under the GNU LGPL 2.1; its source is at",
  "https://github.com/oven-sh/WebKit. See https://bun.sh/docs/project/licensing.",
  "The .mjs bundle contains no runtime: it runs on the Node.js or Bun you already have.",
  "",
];
const licences: Record<string, number> = {};
for (const [name, dir] of [...pkgDirs].sort()) {
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { version: string; license?: string; repository?: string | { url: string } };
  const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.|$)/i.test(f));
  const lic = pkg.license ?? "UNKNOWN";
  if (!/^(MIT|ISC|0BSD|BSD-[23]-Clause|Apache-2\.0)$/.test(lic)) throw new Error(`${name} has licence ${lic}: review it before bundling.`);
  licences[lic] = (licences[lic] ?? 0) + 1;
  const repo = typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url ?? "";
  notices.push("=".repeat(78), `${name} ${pkg.version} (${lic})${repo ? ` ${repo}` : ""}`, "", file ? readFileSync(join(dir, file), "utf8").trim() : `Licence: ${lic} (no licence file shipped in the package).`, "");
}
writeFileSync(join(dist, "THIRD_PARTY_NOTICES.txt"), notices.join("\n") + "\n");
rmSync(join(dist, "meta.json"));
console.log(`Bundled packages: ${pkgDirs.size} (${Object.entries(licences).map(([k, n]) => `${n} ${k}`).join(", ")})`);

// 3. Standalone binaries.
for (const t of targets) {
  const out = join(dist, `toolkit-mcp-${t}${t.startsWith("windows") ? ".exe" : ""}`);
  run(["build", "src/main.ts", "--compile", "--minify", "--sourcemap=none", `--target=bun-${t}`, "--outfile", out]);
}

// 4. Checksums.
const sums = readdirSync(dist).filter((f) => f.startsWith("toolkit-mcp")).sort().map((f) => {
  const b = readFileSync(join(dist, f));
  console.log(`${f.padEnd(34)} ${(statSync(join(dist, f)).size / 1024 / 1024).toFixed(1)} MB`);
  return `${createHash("sha256").update(b).digest("hex")}  ${f}`;
});
writeFileSync(join(dist, "SHA256SUMS"), sums.join("\n") + "\n");
