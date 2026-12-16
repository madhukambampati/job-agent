import { test } from "node:test";
import assert from "node:assert/strict";
import { pagesPreview, workerPreview } from "../apps/web/build/preview.ts";
import { checksum, entry, pagesDeployment, verifyPreview } from "./preview-https.mjs";

const revision = "ab".repeat(6);
const id = "12345678-abcd-abcd-abcd-123456789000";
const js = "test build";
const build = { path: "/assets/index-abc_123.js", digest: checksum(js) };
const html = '<meta name="robots" content="noindex" /><script type="module" src="' + build.path + '"></script>';

function responses(t, change = {}) {
  return t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.redirect, "error");
    assert.equal(opts.cache, "no-store");
    assert.equal(opts.dispatcher, undefined);
    if (change.tls) throw new TypeError("certificate failure");
    const u = new URL(url);
    const marker = { origin: change.origin ?? (u.origin === workerPreview ? workerPreview : pagesPreview), revision: change.revision ?? revision };
    const files = new Map([
      ["/preview-build.json", [JSON.stringify(marker), "application/json"]],
      ["/", [change.html ?? html, "text/html"]],
      [build.path, [change.js ?? js, change.mime ?? "application/javascript"]],
    ]);
    const [body, type] = files.get(u.pathname);
    return new Response(body, { status: change.status ?? 200, headers: { "Content-Type": type + "; charset=utf-8" } });
  });
}

test("the provider ID can name only a Toolkit Pages deployment", () => {
  assert.equal(pagesDeployment(id), "https://12345678.toolkit-preview-7d5.pages.dev");
  for (const value of ["", "wrong", "https://example.org", id + ".example.org", id + "/"]) {
    assert.throws(() => pagesDeployment(value));
  }
  assert.equal(entry(html), build.path);
  assert.throws(() => entry(html.replace(build.path, "/assets/index-../other.js")));
});

test("checks the deployment and both stable previews against the build", async t => {
  const fetch = responses(t);
  for (const origin of [pagesPreview, workerPreview]) await verifyPreview(origin, revision, build);
  await verifyPreview(pagesDeployment(id), revision, build, id);
  await assert.rejects(verifyPreview("https://example.org", revision, build, id), /Unapproved/);
  assert.equal(fetch.mock.callCount(), 9);
});

for (const [name, change, reason] of [
  ["TLS", { tls: true }, /certificate/],
  ["redirect", { status: 302 }, /Unexpected/],
  ["origin", { origin: workerPreview }, /origin/],
  ["stale commit", { revision: "cd".repeat(6) }, /revision/],
  ["production page", { html: html.replace("noindex", "index") }, /robots/],
  ["stale HTML", { html: html.replace("abc_123", "older") }, /entry script/],
  ["asset fallback", { mime: "text/html" }, /Unexpected/],
  ["wrong asset bytes", { js: "stale script" }, /checksum/],
]) {
  test("withholds the preview link on " + name, async t => {
    responses(t, change);
    await assert.rejects(verifyPreview(pagesPreview, revision, build), reason);
  });
}
