import { appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { pagesPreview, workerPreview } from "../apps/web/build/preview.ts";
import { localBuild, pagesDeployment, verifyPreview } from "./preview-https.mjs";

const sha = process.env.GITHUB_SHA || execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
if (!/^[a-f0-9]{40}$/i.test(sha)) throw new Error("Expected a full Git commit ID");
const revision = sha.toLowerCase().slice(0, 12);
const summary = process.env.GITHUB_STEP_SUMMARY;
const out = ["### Toolkit HTTPS previews", "", "Expected revision `" + revision + "`", ""];
const build = localBuild();
const deploymentId = process.env.TOOLKIT_PAGES_DEPLOYMENT_ID;
const diagnostic = e => e.cause?.code || e.message;

if (process.env.TOOLKIT_HEAD_SHA && process.env.TOOLKIT_HEAD_SHA !== sha) {
  if (!/^[a-f0-9]{40}$/.test(process.env.TOOLKIT_HEAD_SHA)) throw new Error("Invalid branch head");
  out.push("A newer commit replaced this run. No preview links published.");
} else {
  for (const [label, origin] of [["Pages", pagesPreview], ["Workers", workerPreview]]) {
    try {
      await verifyPreview(origin, revision, build);
      out.push("- [" + label + " preview](" + origin + "/) verified over HTTPS");
    } catch (error) {
      out.push("- " + label + " failed verification. Link withheld.");
      console.error(label, diagnostic(error));
      process.exitCode = 1;
    }
  }
  if (deploymentId) {
    const url = pagesDeployment(deploymentId);
    // A separate, optional address. Never use a failed hostname as an application link.
    try {
      await verifyPreview(url, revision, build, deploymentId);
      out.push("- [Pages deployment](" + url + "/) verified over HTTPS");
    } catch (error) {
      const message = "Pages deployment " + deploymentId + " failed HTTPS verification at " +
        new Date().toISOString() + " (" + diagnostic(error) + "). Deployment link withheld.";
      out.push("", "**Warning** " + message);
      console.warn(message);
    }
  }
}
console.log(out.join("\n"));
if (summary) appendFileSync(summary, out.join("\n") + "\n");
