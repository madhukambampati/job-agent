import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
import { pagesPreview, workerPreview } from "../../apps/web/build/preview";

// Explicitly target this project's two approved preview hosts, never another live product.
const target = new URL(process.env.TOOLKIT_PREVIEW_URL || pagesPreview);
if (![pagesPreview, workerPreview].includes(target.origin) || target.protocol !== "https:" || target.username || target.password || target.pathname !== "/" || target.search || target.hash) {
  throw new Error("Live tests may target only the approved Toolkit preview origins.");
}
const channel = process.env.TOOLKIT_BROWSER_CHANNEL;

export default defineConfig({
  ...base,
  webServer: undefined,
  workers: 2,
  use: { ...base.use, baseURL: target.origin },
  projects: base.projects?.map((project) => ({ ...project, use: { ...project.use, ...(channel ? { channel } : {}) } })),
  outputDir: "test-results/live-artifacts",
  reporter: [["list"], ["json", { outputFile: "test-results/live-results.json" }], ["html", { outputFolder: "playwright-report/live", open: "never" }]],
});
