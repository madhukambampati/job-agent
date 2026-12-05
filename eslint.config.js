// Root ESLint entry: reuses the web app's config (its plugins resolve from apps/web) so one run
// covers the app, the shared packages and the tool modules. tools/job-agent-local keeps its own checks.
import web from "./apps/web/eslint.config.js";

export default [{ ignores: ["**/dist/**", "**/node_modules/**", "tools/**", "tests/e2e/test-results/**", "tests/e2e/playwright-report/**", "**/routeTree.gen.ts"] }, ...web];
