/**
 * Full licence texts for every npm package this build ships (Phase 18, D-119).
 *
 * The plugin records the packages behind every module in the main bundle and in worker bundles,
 * and behind every emitted asset (fonts, wasm, `?url` files), plus packages whose files are copied
 * by other plugins (pdf.js data, OCR models). It writes dist/licenses/third-party-licenses.txt with
 * each package's name, version, licence and the licence and notice files from the package itself.
 * The build fails on a licence that isn't allowed, or one allowed only for a named package.
 */
import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

/** Permissive licences any package may use (SPDX, as written in package.json). */
const PERMISSIVE = new Set(["MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause", "0BSD", "Apache-2.0", "Unlicense", "Zlib", "(MIT AND Zlib)", "(MIT OR Apache-2.0)", "(MIT OR GPL-3.0-or-later)"]);
/** Licences allowed only for these packages, each shipped unmodified in its own file with a notice (AGENTS.md). */
const NAMED: Record<string, RegExp> = {
  "LGPL-3.0": /^libheif-js$/,
  "MPL-2.0": /^mediabunny$/,
  "OFL-1.1": /^@fontsource(-variable)?\//,
};

export interface PackageInfo {
  name: string;
  version: string;
  license: string;
  texts: { file: string; text: string }[];
}

/** The package directory for a module id or file path inside node_modules, or undefined. */
export function packageDirOf(id: string): string | undefined {
  const clean = id.replace(/^\0/, "").split("?")[0]!;
  const i = clean.lastIndexOf("/node_modules/");
  if (i < 0) return undefined;
  const rest = clean.slice(i + "/node_modules/".length).split("/");
  const name = rest[0]!.startsWith("@") ? rest.slice(0, 2).join("/") : rest[0]!;
  return clean.slice(0, i + "/node_modules/".length) + name;
}

export function licenseAllowed(name: string, license: string): boolean {
  if (PERMISSIVE.has(license)) return true;
  const only = NAMED[license];
  return Boolean(only && only.test(name));
}

const LICENSE_FILE = /^(licen[cs]e|copying|notice)([.-].*)?$/i;

export function readPackage(dir: string): PackageInfo {
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")) as { name: string; version: string; license?: string | { type: string } };
  const license = typeof pkg.license === "string" ? pkg.license : pkg.license?.type ?? "UNKNOWN";
  const texts = fs.readdirSync(dir).filter((f) => LICENSE_FILE.test(f)).sort().map((file) => ({ file, text: fs.readFileSync(path.join(dir, file), "utf8").trim() }));
  return { name: pkg.name, version: pkg.version, license, texts };
}

export function renderNotices(pkgs: PackageInfo[]): string {
  const head = [
    "Third-party licences",
    "====================",
    "",
    "Every npm package whose code, fonts or data this site serves, with its licence as published in",
    "that package. Generated at build time. See THIRD_PARTY_NOTICES.txt in this folder for the",
    "components with extra terms (LGPL, MPL) and where to get their source.",
    "",
  ].join("\n");
  const body = pkgs.map((p) => {
    const title = `${p.name} ${p.version} (${p.license})`;
    const texts = p.texts.length ? p.texts.map((t) => (p.texts.length > 1 ? `[${t.file}]\n${t.text}` : t.text)).join("\n\n") : `This package includes no licence file. Its package.json gives the licence as ${p.license}.`;
    return `${title}\n${"-".repeat(title.length)}\n${texts}\n`;
  });
  return `${head}\n${body.join("\n")}`;
}

/** Main-build and worker-build plugins sharing one record. `extraDirs` are package directories copied by other plugins. */
export function thirdPartyLicenses(extraDirs: () => string[]): { main: Plugin; worker: () => Plugin } {
  const dirs = new Set<string>();
  const record = (bundle: Record<string, { type: string; modules?: Record<string, unknown>; originalFileNames?: string[] }>) => {
    for (const out of Object.values(bundle)) {
      const ids = out.type === "chunk" ? Object.keys(out.modules ?? {}) : out.originalFileNames ?? [];
      for (const id of ids) {
        const dir = packageDirOf(path.isAbsolute(id) || id.startsWith("\0") ? id : path.resolve(id));
        if (dir) dirs.add(dir);
      }
    }
  };
  let outDir = "dist";
  const main: Plugin = {
    name: "platform-third-party-licenses",
    apply: "build",
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    generateBundle(_o, bundle) {
      record(bundle as never);
    },
    writeBundle() {
      for (const d of extraDirs()) dirs.add(d);
      const byName = new Map<string, PackageInfo>();
      for (const d of dirs) {
        if (!fs.existsSync(path.join(d, "package.json"))) continue;
        const p = readPackage(fs.realpathSync(d));
        byName.set(`${p.name}@${p.version}`, p);
      }
      const pkgs = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
      const bad = pkgs.filter((p) => !licenseAllowed(p.name, p.license));
      if (bad.length) throw new Error(`Licences not allowed in the site bundle: ${bad.map((p) => `${p.name}@${p.version} (${p.license})`).join(", ")}. See AGENTS.md before adding one.`);
      fs.mkdirSync(path.join(outDir, "licenses"), { recursive: true });
      fs.writeFileSync(path.join(outDir, "licenses", "third-party-licenses.txt"), renderNotices(pkgs));
    },
  };
  const worker = (): Plugin => ({ name: "platform-third-party-licenses-worker", generateBundle(_o, bundle) { record(bundle as never); } });
  return { main, worker };
}
