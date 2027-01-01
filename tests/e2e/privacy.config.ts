import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./privacy", timeout: 60000, retries: 0, workers: 1,
  use: { baseURL: "http://127.0.0.1:4387", serviceWorkers: "block" },
  outputDir: "../../test-results/privacy-browser",
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], channel: process.env.TOOLKIT_BROWSER_CHANNEL } },
    { name: "webkit", use: { ...devices["iPhone 13"], browserName: "webkit" } },
  ],
  webServer: [4387,4388,4389].map(port => ({
    command: "cd ../../apps/web && node_modules/.bin/vite preview --host 127.0.0.1 --strictPort --port " + port +
      (port !== 4388 ? " --outDir ../../test-results/privacy-site" : ""),
    url: "http://127.0.0.1:" + port, reuseExistingServer: false,
  })),
});
