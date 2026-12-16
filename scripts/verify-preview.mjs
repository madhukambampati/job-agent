// Release operator check. No redirects, certificate exceptions or arbitrary URLs.
import { appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { pagesPreview, workerPreview } from "../apps/web/build/preview.ts";

const sha = process.env.GITHUB_SHA || execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
if (!/^[a-f0-9]{40}$/i.test(sha)) throw new Error("Expected a full Git commit ID");
const revision = sha.toLowerCase().slice(0, 12);
const summary = process.env.GITHUB_STEP_SUMMARY;
const out = ["### Toolkit HTTPS previews", "", "Expected revision `" + revision + "`", ""];

async function request(origin, path, type) {
  const response = await fetch(origin + path, {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (response.status !== 200 || response.headers.get("content-type")?.split(";")[0] !== type) {
    throw new Error("Unexpected response from " + path + " (HTTP " + response.status + ")");
  }
  return response;
}

for (const [label, origin] of [["Pages", pagesPreview], ["Workers", workerPreview]]) {
  try {
    const marker = await request(origin, "/preview-build.json", "application/json");
    const release = await marker.json();
    if (release.origin !== origin) throw new Error("Unexpected deployment origin");
    if (release.revision !== revision) {
      // A later push may already have replaced this run on the shared host.
      out.push("- " + label + " serves a different revision. Link withheld.");
      if (!summary) process.exitCode = 1;
      continue;
    }
    const html = await (await request(origin, "/", "text/html")).text();
    if (!html.includes('name="robots" content="noindex"') || !html.includes('src="/assets/index-')) {
      throw new Error("Expected the Toolkit preview home page");
    }
    out.push("- [" + label + " preview](" + origin + "/) verified over HTTPS");
  } catch (error) {
    out.push("- " + label + " failed verification. Link withheld.");
    console.error(label, error.message, error.cause?.code ?? "");
    process.exitCode = 1;
  }
}
console.log(out.join("\n"));
if (summary) appendFileSync(summary, out.join("\n") + "\n");
