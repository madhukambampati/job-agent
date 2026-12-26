import { defineConfig, devices } from "@playwright/test";
import live from "./playwright.live.config";

// Use the same approved live origins and privacy checks as the Chrome suite.
// Browser printing via page.pdf() and fake capture devices remain Chromium-specific.
export default defineConfig({
  ...live,
  workers: 1,
  projects: [{ name: "webkit-mobile", use: { ...devices["iPhone 13"], browserName: "webkit" } }],
  outputDir: "test-results/webkit-live-artifacts",
  reporter: [["list"], ["json", { outputFile: "test-results/webkit-live-results.json" }]],
});
