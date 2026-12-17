import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
import { liveOrigin } from "./site-target";

// Preview remains the default. Production requires TOOLKIT_PRODUCTION_URL=https://toolkit-ondevice.pages.dev.
const baseURL = liveOrigin(process.env);
const channel = process.env.TOOLKIT_BROWSER_CHANNEL;

export default defineConfig({
  ...base,
  webServer: undefined,
  workers: 2,
  use: { ...base.use, baseURL },
  projects: base.projects?.map((project) => ({ ...project, use: { ...project.use, ...(channel ? { channel } : {}) } })),
  outputDir: "test-results/live-artifacts",
  reporter: [["list"], ["json", { outputFile: "test-results/live-results.json" }], ["html", { outputFolder: "playwright-report/live", open: "never" }]],
});
