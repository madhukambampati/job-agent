import { defineConfig } from "@playwright/test";
import local from "./playwright.config";
import webkit from "./playwright.webkit.config";

// Use the live WebKit device profile against the local production build in CI.
export default defineConfig({ ...local, projects: webkit.projects, workers: 1 });
