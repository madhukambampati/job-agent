import { enabled, releaseFlags } from "../../packages/core/src/release";
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { SOURCES } from "../../modules/private-ai/src/sources";
import { MANIFEST } from "../../modules/private-ai/src/manifest";
import { productFlags } from "./src/lib/products";
import { brandHomeHtml, sitePages } from "./build/pages";
import { thirdPartyLicenses } from "./build/notices";
import { toolLimitations } from "./build/limitations";
import { DATA_FILES, PYODIDE_PATH, PYODIDE_VERSION, SCRIPT_FILES } from "../../modules/data-lab/src/python/files";

/**
 * Content Security Policy for production builds (a <meta> tag, since static hosting may not
 * set headers). Scripts, workers, fonts and data requests are same-origin only. Images allow
 * data: and blob: (invoice logos, previews) and https: (remote Markdown images, which the
 * editor blocks unless the user turns them on). All pages block both JavaScript eval and
 * WebAssembly compilation. Not applied in dev because Vite injects inline scripts.
 */
// An opaque iframe cannot rely on the parent service worker for its navigation.
// Bundle the same fixed runner for offline use. Only its exact bytes may execute
// in srcdoc, never the contents of the editor.
const runner = fs.readFileSync(new URL("./public/sandbox/runner.js", import.meta.url), "utf8").replaceAll("\r\n", "\n");
if (/<\/script/i.test(runner)) throw new Error("Invalid sandbox runner source");
const runnerHash = `'sha256-${crypto.createHash("sha256").update(runner).digest("base64")}'`;
const runnerDoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${runnerHash}; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>Code sandbox</title><script>${runner}</script>`;

export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  `script-src-elem 'self' ${runnerHash}`,
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'", "frame-src 'self' blob:",
  "form-action 'none'",
].join("; ");

// Workers loaded from a same-origin file use the CSP on their own response. Grant WebAssembly
// only to the exact build outputs that need it. No wildcard can also match a page or a
// different worker. OCR, MP3, WebP and Python get their bytes from the page or from script files of this
// site and have no network access, so code typed into the Python page can't send anything.
function decoderPolicies(outDir: string) {
  const files = fs.readdirSync(path.join(outDir, "assets"));
  const policies = new Map<string, string>();
  for (const [pattern, scripts, connections] of [
    [/^heic\.worker-[\w-]+\.js$/, "'self'", "'self'"],
    [/^pdf\.worker\.min-[\w-]+\.mjs$/, "'self'", "'self'"],
    [/^ocr\.worker-[\w-]+\.js$/, "blob:", "'none'"],
    [/^mediabunny-mp3-encoder\.worker-[\w-]+\.js$/, "'self'", "'none'"],
    [/^webp\.worker-[\w-]+\.js$/, "'self'", "'none'"],
    [/^python\.worker-[\w-]+\.js$/, "'self'", "'none'"],
    [/^sql\.worker-[\w-]+\.js$/, "'self'", "'self'"],
  ] as const) {
    const matches = files.filter(name => pattern.test(name));
    if (matches.length !== 1) throw new Error(`Expected one decoder worker matching ${pattern}, found ${matches.length}`);
    policies.set(`/assets/${matches[0]}`, [
      "default-src 'none'", `script-src ${scripts} 'wasm-unsafe-eval'`, `connect-src ${connections}`,
      "worker-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
    ].join("; "));
  }
  return policies;
}

function sitePlugin(brandName: string): Plugin {
  let outDir = "dist";
  return {
    name: "platform-site",
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    // Vite preview does not interpret Cloudflare's _headers. Exercise the same worker
    // restrictions in the production-build browser tests, including offline reloads.
    configurePreviewServer(server) {
      const policies = decoderPolicies(outDir);
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url ?? "").split("?")[0]!;
        res.setHeader("Content-Security-Policy", policies.get(pathname) ?? `${CSP}; frame-ancestors 'self'`);
        next();
      });
    },
    // Cloudflare joins overlapping header values. Detach the page policy before setting
    // each worker policy, or the browser would enforce both and still block the decoder.
    closeBundle() {
      const file = path.join(outDir, "_headers");
      if (!fs.existsSync(file)) return;
      const text = fs.readFileSync(file, "utf8");
      if (!text.includes("%CSP%")) return;
      const rules = Array.from(decoderPolicies(outDir), ([url, policy]) =>
        `${url}\n  ! Content-Security-Policy\n  Content-Security-Policy: ${policy}`);
      fs.writeFileSync(file, text.replaceAll("%CSP%", CSP) + "\n" + rules.join("\n\n") + "\n");
    },
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        let out = brandHomeHtml(html, brandName);
        if (!ctx.server) out = out.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
        return out;
      },
    },
  };
}

/**
 * pdf.js needs data files at run time: character maps (CJK text), the standard fonts (PDFs that
 * don't embed their fonts) and decoders for JPEG 2000, JBIG2 and colour profiles. They are served
 * from this site under /pdfjs/ (copied at build, served from node_modules in dev), never from a
 * CDN. pdf.js fetches each file only when a PDF needs it. The QuickJS sandbox for PDF scripts is
 * left out: scripting stays off.
 */
const PDFJS_DIRS = ["cmaps", "standard_fonts", "wasm", "iccs"];
const PDFJS_SKIP = /quickjs/i;
function pdfjsAssets(): Plugin {
  const root = path.dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
  let outDir = "dist";
  return {
    name: "pdfjs-assets",
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = /^(?:.*?)\/pdfjs\/([a-z_]+)\/([\w.-]+)$/.exec((req.url ?? "").split("?")[0]!);
        if (!m || !PDFJS_DIRS.includes(m[1]!) || PDFJS_SKIP.test(m[2]!)) return next();
        const file = path.join(root, m[1]!, m[2]!);
        if (!fs.existsSync(file)) return next();
        res.setHeader("Content-Type", file.endsWith(".wasm") ? "application/wasm" : "application/octet-stream");
        fs.createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      for (const dir of PDFJS_DIRS) {
        const dest = path.join(outDir, "pdfjs", dir);
        fs.mkdirSync(dest, { recursive: true });
        for (const f of fs.readdirSync(path.join(root, dir))) {
          if (!PDFJS_SKIP.test(f)) fs.copyFileSync(path.join(root, dir, f), path.join(dest, f));
        }
      }
    },
  };
}

/** Python runtime for the Python Playground: unmodified npm files under a versioned path, fetched on first use. */
function pythonAssets(): Plugin {
  const root = path.dirname(createRequire(path.resolve(__dirname, "../../modules/data-lab/package.json")).resolve("pyodide/package.json"));
  const files: readonly string[] = [...DATA_FILES, ...SCRIPT_FILES];
  let outDir = "dist";
  return {
    name: "python-runtime",
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = (req.url ?? "").split("?")[0]!.split(`/${PYODIDE_PATH}`)[1];
        if (!name || !files.includes(name)) return next();
        res.setHeader("Content-Type", name.endsWith(".wasm") ? "application/wasm" : name.endsWith(".mjs") ? "text/javascript" : "application/octet-stream");
        fs.createReadStream(path.join(root, name)).pipe(res);
      });
    },
    closeBundle() {
      const { version } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")) as { version: string };
      if (version !== PYODIDE_VERSION) throw new Error(`modules/data-lab/src/python/files.ts names Pyodide ${PYODIDE_VERSION}, but ${version} is installed`);
      const dest = path.join(outDir, PYODIDE_PATH);
      fs.mkdirSync(dest, { recursive: true });
      for (const f of files) fs.copyFileSync(path.join(root, f), path.join(dest, f));
    },
  };
}

/**
 * Private AI model files (D-106): copied from their pinned npm packages to /models/ at build and
 * served from node_modules in dev. The build fails if a file's size or SHA-256 differs from
 * modules/private-ai/src/manifest.ts, so the site never serves a model the browser would reject.
 * They are downloaded only when a user approves, never by the service worker.
 */
function modelAssets(): Plugin {
  const req = createRequire(path.resolve(__dirname, "../../modules/private-ai/package.json"));
  const fileOf = (s: (typeof SOURCES)[number]) => path.join(path.dirname(req.resolve(`${s.pkg}/package.json`)), s.file);
  let outDir = "dist";
  return {
    name: "private-ai-models",
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req2, res, next) => {
        const m = /\/models\/(.+)$/.exec((req2.url ?? "").split("?")[0]!);
        const s = m && SOURCES.find((x) => x.path === m[1]);
        if (!s) return next();
        res.setHeader("Content-Type", "application/octet-stream");
        fs.createReadStream(fileOf(s)).pipe(res);
      });
    },
    closeBundle() {
      for (const s of SOURCES) {
        const bytes = fs.readFileSync(fileOf(s));
        const want = MANIFEST[s.path];
        const got = crypto.createHash("sha256").update(bytes).digest("hex");
        if (!want || want.bytes !== bytes.length || want.sha256 !== got) throw new Error(`Model file ${s.path} does not match its pinned manifest entry. Run: pnpm --filter @platform/private-ai manifest`);
        const dest = path.join(outDir, "models", s.path);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, bytes);
      }
    },
  };
}

/**
 * Offline support: writes dist/sw.js listing this build's files. The app shell (the canonical base URL, its
 * entry script and style, fonts, icons) is cached when the worker installs; every other script,
 * style and decoder is cached afterwards, unless the browser asks to save data. The PDF reader's
 * data files (/pdfjs/) are cached as they are used.
 */
function serviceWorker(): Plugin {
  let outDir = "dist", base = "/";
  const chunks = new Map<string, string>();
  return {
    name: "platform-sw",
    apply: "build",
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
      base = c.base;
    },
    writeBundle(_, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type !== "chunk") continue;
        for (const id of output.moduleIds) chunks.set(id, base + output.fileName);
      }
    },
    closeBundle: {
      order: "post",
      handler() {
        const html = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
        const linked = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]!).filter((u) => u.startsWith(base) && !u.startsWith("//"));
        // Pages redirects /index.html to /. Replaying that redirected response during an
        // offline navigation fails in Chrome; cache the canonical navigation URL instead.
        const shell = [...new Set([base, ...linked])];
        const assets = [...fs.readdirSync(path.join(outDir, "assets")).map((f) => `${base}assets/${f}`), `${base}sandbox/runner/`, `${base}sandbox/runner.js`].filter((u) => !shell.includes(u)).sort();
        const sizes = assets.map(url => fs.statSync(path.join(outDir, url.slice(base.length), url.endsWith("/") ? "index.html" : "")).size);
        // A worker's own requests are absent from the document's resource
        // timings. PDF.js also loads only after the controller takes over.
        // Associate just these runtimes with the chunks that use them.
        const chunk = (suffix: string) => [...chunks].find(([id]) => id.endsWith(suffix))?.[1];
        // A tool can open header search offline without having used it
        // online. Warm its aliases with the visited assets, outside the
        // page's critical path and only when offline caching is enabled.
        const keywords = chunk("virtual:tool-keywords");
        if (!keywords || !assets.includes(keywords)) throw new Error("Missing offline search index");
        const related = [
          [chunk("/modules/pdf-tools/src/components/pdf-list.tsx"), chunk("/pdfjs-dist/build/pdf.mjs"), assets.find(u => /\/pdf\.worker\.min-[\w-]+\.mjs$/.test(u))],
          // The editor registers these faces only after a PDF opens. Keep
          // all four styles available on the very first offline reload.
          [chunk("/modules/pdf-tools/src/tools/SignPdf.tsx"), ...["great-vibes", "caveat", "pacifico"].map(family =>
            assets.find(url => url.startsWith(`${base}assets/${family}-latin-400-normal-`) && url.endsWith(".woff2")))],
          [chunk("/modules/image-tools/src/tools/ImageConverter.tsx"), assets.find(u => /\/webp\.worker-[\w-]+\.js$/.test(u)), assets.find(u => /\/webp_enc-[\w-]+\.wasm$/.test(u))],
          [chunk("/modules/data-lab/src/sql/SqlPlayground.tsx"), assets.find(u => /\/sql\.worker-[\w-]+\.js$/.test(u)), assets.find(u => /\/sql-wasm-browser-[\w-]+\.wasm$/.test(u))],
        ].map(group => group.map(url => {
          const index = url ? assets.indexOf(url) : -1;
          if (index < 0) throw new Error(`Missing offline dependency in ${JSON.stringify(group)}`);
          return index;
        }));
        const hash = crypto.createHash("sha256").update(JSON.stringify([shell, assets, related, keywords]));
        for (const file of ["_headers", "sandbox/runner.js", "app-start.js"]) hash.update(fs.readFileSync(path.join(outDir, file)));
        const version = hash.digest("hex").slice(0, 12);
        const src = fs.readFileSync(path.resolve(__dirname, "sw/sw-template.js"), "utf8")
          .replace("__VERSION__", version).replace("__BASE__", base).replace("__PYTHON__", base + PYODIDE_PATH)
          .replace("__RELATED__", JSON.stringify(related))
          .replace("__KEYWORDS__", JSON.stringify(keywords))
          .replace("__SIZES__", JSON.stringify(sizes)).replace("__SHELL__", JSON.stringify(shell)).replace("__ASSETS__", JSON.stringify(assets));
        fs.writeFileSync(path.join(outDir, "sw.js"), src);
      },
    },
  };
}

/** Packages whose files are copied outside the bundle: pdf.js data, model files and the Python runtime. */
function copiedPackageDirs(): string[] {
  const web = createRequire(import.meta.url);
  const ai = createRequire(path.resolve(__dirname, "../../modules/private-ai/package.json"));
  const lab = createRequire(path.resolve(__dirname, "../../modules/data-lab/package.json"));
  return [path.dirname(web.resolve("pdfjs-dist/package.json")), path.dirname(lab.resolve("pyodide/package.json")), ...new Set(SOURCES.map((s) => path.dirname(ai.resolve(`${s.pkg}/package.json`))))];
}
const licences = thirdPartyLicenses(copiedPackageDirs);

export default defineConfig(({ mode, command, isPreview }) => ({
  define: { __TOOLKIT_RUNNER_DOC__: JSON.stringify(runnerDoc), __TOOLKIT_PRODUCTS__: JSON.stringify(productFlags(process.env, command === "serve" && !isPreview)) },
  plugins: [
    sitePlugin(loadEnv(mode, process.cwd(), "VITE_").VITE_BRAND_NAME?.trim() || "Toolkit"),
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
      routeFileIgnorePattern: "^(" + Object.keys(releaseFlags).filter(id => !enabled(id)).join("|") + ")\\.tsx$",
    }),
    react(),
    tailwindcss(),
    pdfjsAssets(),
    modelAssets(),
    pythonAssets(),
    serviceWorker(),
    toolLimitations(__dirname),
    licences.main,
    sitePages(loadEnv(mode, process.cwd(), "VITE_").VITE_BRAND_NAME?.trim() || "Toolkit", loadEnv(mode, process.cwd(), "VITE_").VITE_SITE_URL),
  ],
  worker: {
    plugins: () => [licences.worker()],
  },
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(__dirname, "./src") },
      // The package's export map hides this file, which must be served unmodified on its own.
      { find: /^mp3-encoder-worker(?=\?)/, replacement: path.join(path.dirname(createRequire(path.resolve(__dirname, "../../modules/media/package.json")).resolve("@mediabunny/mp3-encoder")), "mediabunny-mp3-encoder.worker.js") },
    ],
    dedupe: ["react", "react-dom"],
  },
  optimizeDeps: {
    entries: ["index.html", "src/**/*.{ts,tsx,js,jsx}"],

    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "@radix-ui/react-select",
      "@radix-ui/react-slot",
      "@radix-ui/react-alert-dialog",
      "class-variance-authority",
      "clsx",
      "tailwind-merge",
    ],
  },
  build: {
    rollupOptions: {
      output: {
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          // The Base64 shortcuts and their parent share the editor and every dependency.
          // Group only the lazy components so a breadcrumb click needs no second fetch
          // that WebKit could interrupt on a fast document change.
          if (/\/routes\/base64(?:-encode|-decode)?\.tsx\?tsr-split=component$/.test(id)) return "base64";
          // Keep the framework cacheable separately from the route catalogue and app shell.
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react-runtime";
          if (id.includes("/@cantoo/pdf-lib/es/packages/standard-fonts/") && id.endsWith(".json")) return "pdf-font-data";

          // Keep MPL code isolated in mediabunny-* files. Its codecs and readers mutually
          // import each other. Split the leaf utilities and downstream writers around them.
          if (id.includes("/node_modules/mediabunny/")) {
            if (/\/(logging|misc|metadata|packet|resample|sample|segmented-input)\.js$/.test(id)) return "mediabunny-samples";
            if (/\/(index|conversion|output|output-format|target|writer|muxer|[\w-]+-(boxes|muxer|writer))\.js$/.test(id)) return "mediabunny-output";
            return "mediabunny";
          }
        },
      },
    },
  },
  server: {
    host: "0.0.0.0",
    strictPort: false,
    // Skip watching large generated trees so the dev server doesn't crash with
    // ENAMETOOLONG while crawling them. Baked in here so it no longer needs to
    // be patched into every sandbox at boot.
    watch: {
      ignored: [
        "**/node_modules/**",
        "**/dist/**",
      ],
    },
  },
}));
