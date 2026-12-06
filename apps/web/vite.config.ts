import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

/**
 * Content Security Policy for production builds (a <meta> tag, since static hosting may not
 * set headers). Scripts, workers, fonts and data requests are same-origin only. Images allow
 * data: and blob: (invoice logos, previews) and https: (remote Markdown images, which the
 * editor blocks unless the user turns them on). 'wasm-unsafe-eval' allows compiling WebAssembly
 * (the HEIC decoder) and nothing else: JavaScript eval stays blocked. Not applied in dev: Vite
 * injects inline scripts.
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join("; ");

function sitePlugin(brandName: string): Plugin {
  return {
    name: "platform-site",
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        let out = html.replaceAll("%VITE_BRAND_NAME_OR_DEFAULT%", brandName);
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

/**
 * Offline support: writes dist/sw.js listing this build's files. The app shell (index.html, its
 * entry script and style, fonts, icons) is cached when the worker installs; every other script,
 * style and decoder is cached afterwards, unless the browser asks to save data. The PDF reader's
 * data files (/pdfjs/) are cached as they are used.
 */
function serviceWorker(): Plugin {
  let outDir = "dist", base = "/";
  return {
    name: "platform-sw",
    apply: "build",
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
      base = c.base;
    },
    closeBundle: {
      order: "post",
      handler() {
        const html = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
        const linked = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]!).filter((u) => u.startsWith(base) && !u.startsWith("//"));
        const shell = [...new Set([`${base}index.html`, ...linked])];
        const assets = fs.readdirSync(path.join(outDir, "assets")).map((f) => `${base}assets/${f}`).filter((u) => !shell.includes(u)).sort();
        const version = crypto.createHash("sha256").update(JSON.stringify([shell, assets])).digest("hex").slice(0, 12);
        const src = fs.readFileSync(path.resolve(__dirname, "sw/sw-template.js"), "utf8")
          .replace("__VERSION__", version).replace("__BASE__", base)
          .replace("__SHELL__", JSON.stringify(shell)).replace("__ASSETS__", JSON.stringify(assets));
        fs.writeFileSync(path.join(outDir, "sw.js"), src);
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    sitePlugin(loadEnv(mode, process.cwd(), "VITE_").VITE_BRAND_NAME?.trim() || "Toolkit"),
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
    }),
    react(),
    tailwindcss(),
    pdfjsAssets(),
    serviceWorker(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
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
        // mediabunny (MPL-2.0) ships unmodified in its own file, as AGENTS.md requires for copyleft code.
        manualChunks(id) {
          if (id.includes("/node_modules/mediabunny/")) return "mediabunny";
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
