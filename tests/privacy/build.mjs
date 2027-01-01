import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build, runnerImport } from "../../apps/web/node_modules/vite/dist/node/index.js";

const root = fileURLToPath(new URL("../../apps/web/", import.meta.url));
process.chdir(root);
// runnerImport would otherwise establish development mode before the build,
// removing the production-only first-visit message from this loopback fixture.
process.env.NODE_ENV = "production";
process.env.VITE_TOOL_USAGE = "1";
process.env.TOOLKIT_CAREERKIT_LIVE = process.env.TOOLKIT_TECHVISUAL_LIVE = "0";
const { registry } = (await runnerImport("./src/lib/registry.ts")).module;
const { GROUPS } = (await runnerImport("./src/lib/catalog.ts")).module;
const tools = registry.filter(t => t.status === "available").map(t => ({
  id: t.id, name: t.name, route: t.route, parent: t.variantOf, groups: GROUPS.filter(g => g.match(t)).map(g => g.id),
}));
if (tools.some(t => !t.groups.length)) throw Error("Missing group");
let replaced = false;
await build({
  root, logLevel: "warn", build: { outDir: "../../test-results/privacy-site", emptyOutDir: true },
  plugins: [{ name: "isolated-analytics-test", enforce: "pre", load(id) {
    if (id !== root + "src/lib/analytics-policy.ts") return;
    replaced = true;
    return readFileSync(new URL("./collector.ts", import.meta.url), "utf8");
  } }],
});
if (!replaced) throw Error("Test policy replacement failed");
writeFileSync("../../test-results/privacy-catalogue.json", JSON.stringify(tools, null, 2));
