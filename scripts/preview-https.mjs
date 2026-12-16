// Only verify the two explicitly approved hosts and a Cloudflare-issued deployment ID.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pagesPreview, workerPreview } from "../apps/web/build/preview.ts";

export function pagesDeployment(id) {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) {
    throw new Error("Invalid Pages deployment ID");
  }
  return "https://" + id.slice(0, 8) + "." + new URL(pagesPreview).hostname;
}

export function entry(html) {
  const path = html.match(/<script\b[^>]*\bsrc="(\/assets\/index-[\w-]+\.js)"/)?.[1];
  if (!path) throw new Error("Missing application script");
  return path;
}

export const checksum = data => createHash("sha256").update(data).digest("hex");

export function localBuild(dir = "apps/web/dist") {
  const path = entry(readFileSync(dir + "/index.html", "utf8"));
  return { path, digest: checksum(readFileSync(dir + path)) };
}

async function request(origin, path, types) {
  const response = await fetch(origin + path, {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  const type = response.headers.get("content-type")?.split(";")[0].trim();
  if (response.status !== 200 || !types.includes(type)) {
    throw new Error("Unexpected response from " + path + " (HTTP " + response.status + ")");
  }
  return response;
}

export async function verifyPreview(origin, revision, build, deploymentId) {
  const deployment = deploymentId ? pagesDeployment(deploymentId) : undefined;
  if (origin !== pagesPreview && origin !== workerPreview && origin !== deployment) {
    throw new Error("Unapproved preview host");
  }
  const marker = await (await request(origin, "/preview-build.json", ["application/json"])).json();
  if (marker.origin !== (deployment && origin === deployment ? pagesPreview : origin)) {
    throw new Error("Unexpected deployment origin");
  }
  if (marker.revision !== revision) throw new Error("Preview serves a different revision");
  const html = await (await request(origin, "/", ["text/html"])).text();
  if (!html.includes('name="robots" content="noindex"')) throw new Error("Missing preview robots tag");
  if (entry(html) !== build.path) throw new Error("Preview serves a different entry script");
  const response = await request(origin, build.path, ["text/javascript", "application/javascript"]);
  const digest = checksum(new Uint8Array(await response.arrayBuffer()));
  if (digest !== build.digest) throw new Error("Preview script checksum mismatch");
}
