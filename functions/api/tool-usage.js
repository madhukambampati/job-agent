import { usageIds } from "../../usage/ids.js";

const origin = "https://toolkit-ondevice.pages.dev";
const knownTools = new Set(usageIds);
const maxBytes = 128;
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex" };
const empty = status => new Response(null, { status, headers });

const schema = `CREATE TABLE IF NOT EXISTS tool_usage_daily (
  day TEXT NOT NULL, tool TEXT NOT NULL, event TEXT NOT NULL, n INTEGER NOT NULL,
  PRIMARY KEY (day, tool, event)
) WITHOUT ROWID`;
const increment = `INSERT INTO tool_usage_daily (day, tool, event, n) VALUES (?, ?, ?, 1)
  ON CONFLICT (day, tool, event) DO UPDATE SET n=n+1 WHERE n < 20000`;
let schemaReady = false;

// Enforce the bound on the stream even if Content-Length is absent or wrong.
async function readEvent(request) {
  const length = request.headers.get("Content-Length");
  if (!request.body || (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBytes))) return;
  const bytes = new Uint8Array(maxBytes);
  const reader = request.body.getReader();
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > maxBytes - size) {
        await reader.cancel();
        return;
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  if (length !== null && Number(length) !== size) return;
  const body = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0, size));
  const data = JSON.parse(body);
  // Only the compact shapes emitted by Toolkit. Duplicate keys cannot survive a round trip.
  if (!data || typeof data !== "object" || Array.isArray(data) || JSON.stringify(data) !== body) return;
  const count = Object.keys(data).length;
  if (count === 1 && data.event === "coffee") return { tool: "", event: "coffee" };
  if (count === 2 && knownTools.has(data.tool) && ["success", "failure", "download"].includes(data.event)) {
    return { tool: data.tool, event: data.event };
  }
}

export async function onRequest({ request, env }) {
  if (request.url !== origin + "/api/tool-usage" || env.TOOL_USAGE !== "1" || !env.VISITORS) return empty(404);
  const h = request.headers;
  // A no-referrer POST may serialize Origin as "null". Same-origin fetch metadata
  // is required independently. Missing headers, cross-site and legacy clients fail closed.
  if (request.method !== "POST" || h.get("Sec-Fetch-Site") !== "same-origin" ||
      ![origin, "null"].includes(h.get("Origin")) || h.get("X-Toolkit-Usage") !== "1" ||
      h.has("Cookie") || h.has("Referer") || h.has("Authorization") ||
      h.get("Sec-GPC") === "1" || h.get("DNT") === "1") return empty(403);
  if (h.get("Content-Type") !== "application/json" || h.has("Content-Encoding")) return empty(400);

  const entry = await readEvent(request).catch(() => undefined);
  if (!entry) return empty(400);
  try {
    const db = env.VISITORS;
    // One production binding per isolate. Concurrent cold starts are idempotent.
    if (!schemaReady) {
      if (!(await db.prepare(schema).run()).success) return empty(503);
      schemaReady = true;
    }
    const day = new Date(Date.now()).toISOString().slice(0, 10);
    const result = await db.prepare(increment).bind(day, entry.tool, entry.event).run();
    if (!result.success) return empty(503);
    return empty(result.meta?.changes === 0 ? 429 : 204);
  } catch {
    // No logging, retries, public reports or fallback storage.
    return empty(503);
  }
}
