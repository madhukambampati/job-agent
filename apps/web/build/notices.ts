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
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { Plugin } from "vite";

/** Permissive licences any package may use (SPDX, as written in package.json). */
const PERMISSIVE = new Set(["MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause", "0BSD", "Apache-2.0", "Unlicense", "Zlib", "(MIT AND Zlib)", "(MIT OR Apache-2.0)", "(MIT OR GPL-3.0-or-later)"]);
/** Licences allowed only for these packages, each shipped unmodified in its own file with a notice (AGENTS.md). */
const NAMED: Record<string, RegExp> = {
  "LGPL-3.0": /^libheif-js$/,
  "MPL-2.0": /^(mediabunny|@mediabunny\/mp3-encoder|pyodide)$/,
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

const LICENSE_FILE = /^(mit-)?(licen[cs]e|copying|notice)([.-].*)?$/i;

export function readPackage(dir: string): PackageInfo {
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")) as { name: string; version: string; license?: string | { type: string } };
  const license = typeof pkg.license === "string" ? pkg.license : pkg.license?.type ?? "UNKNOWN";
  const texts = fs.readdirSync(dir).filter((f) => LICENSE_FILE.test(f)).sort().map((file) => ({ file, text: fs.readFileSync(path.join(dir, file), "utf8").trim() }));
  // The npm wrappers declare MIT. Only the Apache-licensed traineddata is
  // copied (see SOURCES and the manifest hash gate), never the wrapper code.
  if (/^@tesseract\.js-data\/(eng|hin|tel)$/.test(pkg.name) && pkg.version === "1.0.0" && license === "MIT") {
    const lang = pkg.name.split("/")[1]!;
    const file = "4.0.0_best_int/" + lang + ".traineddata.gz";
    const source = "https://github.com/naptha/tessdata/blob/b86746569320a6103cea84cc2b8d9ee74f0f45d3/" + file;
    const apache = fs.readFileSync(fileURLToPath(new URL("../public/licenses/Apache-2.0.txt", import.meta.url)), "utf8");
    return { name: pkg.name, version: pkg.version, license: "Apache-2.0", texts: [
      { file, text: "Trained data only. The MIT npm wrapper is not distributed.\n" + source + "\n" + apache.trim() },
    ] };
  }
  if (!texts.length && pkg.name === "react-remove-scroll-bar" && pkg.version === "2.3.8" && license === "MIT") {
    // Upstream licence at 7301c160fda44cb8cf2b9fdfde61efad35736196, absent in the 2.3.8 tarball.
    const url = new URL("./attributions/react-remove-scroll-bar-2.3.8.txt", import.meta.url);
    texts.push({ file: "LICENSE", text: fs.readFileSync(fileURLToPath(url), "utf8").trim() });
  }
  if (!texts.length && pkg.name === "pyodide" && pkg.version === "314.0.8" && license === "MPL-2.0") {
    // The npm archive has no licence file. This is the one in the project's 314.0.8 tag.
    const url = new URL("./attributions/pyodide-314.0.8.txt", import.meta.url);
    texts.push({ file: "LICENSE", text: fs.readFileSync(fileURLToPath(url), "utf8").trim() });
  }
  if (pkg.name === "@jsquash/webp") {
    if (pkg.version !== "1.5.0") throw new Error("Review WebP encoder and its licence");
    const file = "codec/LICENSE.codec.md";
    texts.push({ file, text: fs.readFileSync(path.join(dir, file), "utf8").trim() });
  }
  if (license === "(MIT AND Zlib)") {
    if (pkg.name !== "pako" || pkg.version !== "1.0.11") throw new Error("Review bundled Zlib notices for " + pkg.name);
    const file = "lib/zlib/deflate.js";
    const text = fs.readFileSync(path.join(dir, file), "utf8").split("var utils")[0]!.trim();
    if (!text.includes("This notice may not be removed") || text.length > 2000) throw new Error("Missing pako Zlib notice");
    texts.push({file, text});
  }
  return { name: pkg.name, version: pkg.version, license, texts };
}

export function renderNotices(pkgs: PackageInfo[]): string {
  const head = [
    "Third-party licences",
    "====================",
    "",
    "Runtime packages and the terms for the code, fonts or data actually shipped.",
    "Generated at build time. See THIRD_PARTY_NOTICES.txt in this folder for the",
    "components with extra terms (LGPL, MPL) and where to get their source.",
    "",
  ].join("\n");
  const body = pkgs.map((p) => {
    const title = `${p.name} ${p.version} (${p.license})`;
    if (!p.texts.some(t => /^((mit-)?licen[cs]e|copying|4\.0\.0_best_int)/i.test(t.file) && t.text.trim().length >= 100)) {
      throw new Error("Missing licence text for " + title);
    }
    const texts = p.texts.map(t => (p.texts.length > 1 ? "[" + t.file + "]\n" + t.text : t.text)).join("\n\n");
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
      const sources = new Map<string, string>();
      for (const d of dirs) {
        if (!fs.existsSync(path.join(d, "package.json"))) continue;
        const dir = fs.realpathSync(d);
        const p = readPackage(dir);
        if (p.name === "tesseract.js-core" && p.version !== "7.0.0") throw new Error("Refresh OCR-NOTICES.txt for the new engine");
        if (["mediabunny", "@mediabunny/mp3-encoder", "libheif-js", "pdfjs-dist", "pyodide"].includes(p.name)) {
          const key = p.name + "@" + p.version;
          if (!["mediabunny@1.66.5", "@mediabunny/mp3-encoder@1.66.5", "libheif-js@1.23.7", "pdfjs-dist@6.5.438", "pyodide@314.0.8"].includes(key)) {
            throw new Error("Review source distribution and notices for " + key);
          }
          sources.set(p.name, dir);
        }
        byName.set(`${p.name}@${p.version}`, p);
      }
      const pkgs = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
      const bad = pkgs.filter((p) => !licenseAllowed(p.name, p.license));
      if (bad.length) throw new Error(`Licences not allowed in the site bundle: ${bad.map((p) => `${p.name}@${p.version} (${p.license})`).join(", ")}. See AGENTS.md before adding one.`);
      const dest = path.join(outDir, "licenses");
      fs.mkdirSync(dest, { recursive: true });
      const nativeNotices = fs.readFileSync(path.join(dest, "OCR-NOTICES.txt"), "utf8");
      if (nativeNotices.split("Revision ").length !== 10) throw new Error("Missing native OCR notices");
      const media = sources.get("mediabunny");
      if (media) {
        // Users can retrieve the exact MPL source even if npm is unavailable.
        execFileSync("tar", ["-czf", path.join(dest, "mediabunny-1.66.5-source.tgz"), "-C", media, "src", "package.json", "LICENSE", "README.md"],
          {env: { ...process.env, COPYFILE_DISABLE: "1" }});
      }
      const mp3 = sources.get("@mediabunny/mp3-encoder");
      if (mp3) {
        execFileSync("tar", ["-czf", path.join(dest, "mediabunny-mp3-encoder-1.66.5-source.tgz"), "-C", mp3, "src", "licenses", "package.json", "LICENSE", "README.md"],
          {env: { ...process.env, COPYFILE_DISABLE: "1" }});
        const assets = path.join(outDir, "assets");
        const name = fs.readdirSync(assets).find(n => n.startsWith("mediabunny-mp3-encoder.worker-"));
        if (!name || !fs.readFileSync(path.join(assets, name)).equals(fs.readFileSync(path.join(mp3, "dist/bundles/mediabunny-mp3-encoder.worker.js")))) {
          throw new Error("The MP3 encoder must be shipped separately and unmodified");
        }
        const lame = createHash("sha256").update(fs.readFileSync(path.join(dest, "lame-3.100-source.tar.gz"))).digest("hex");
        if (lame !== "ddfe36cab873794038ae2c1210557ad34857a4b6bdc515785d1da9e175b1da1e") throw new Error("Check the LAME source against the pinned source distribution");
      }
      const heif = sources.get("libheif-js");
      if (heif) {
        const assets = path.join(outDir, "assets");
        for (const ext of ["wasm", "js"]) {
          const name = fs.readdirSync(assets).find(n => n.startsWith("libheif-") && n.endsWith("." + ext));
          if (!name || !fs.readFileSync(path.join(assets, name)).equals(fs.readFileSync(path.join(heif, "libheif-wasm", "libheif." + ext)))) {
            throw new Error("The HEIF library must be shipped separately and unmodified");
          }
        }
      }
      if (sources.has("pdfjs-dist")) {
        const font = fs.readFileSync(path.join(dest, "liberation-fonts-1.07.4-source.tgz"));
        if (createHash("sha256").update(font).digest("hex") !== "ad98b7498dc2992f7f0868f79b65ce4a720a3acdb63ab3f1f1cb6881117a5406") {
          throw new Error("Check the Liberation Sans source against the pinned source distribution");
        }
      }
      fs.writeFileSync(path.join(outDir, "licenses", "third-party-licenses.txt"), renderNotices(pkgs));
    },
  };
  const worker = (): Plugin => ({ name: "platform-third-party-licenses-worker", generateBundle(_o, bundle) { record(bundle as never); } });
  return { main, worker };
}
