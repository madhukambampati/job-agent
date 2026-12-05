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

export default defineConfig(({ mode }) => ({
  plugins: [
    sitePlugin(loadEnv(mode, process.cwd(), "VITE_").VITE_BRAND_NAME?.trim() || "Toolkit"),
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
    }),
    react(),
    tailwindcss(),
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
