import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { usageIds } from "../usage/ids.js";

const origin = "https://toolkit-ondevice.pages.dev";
const url = origin + "/api/tool-usage";
const valid = JSON.stringify({ tool: "merge-pdf", event: "success" });
let isolate = 0;

async function setup(t) {
  // A fresh isolate and a real in-memory SQLite database per test.
  const { onRequest } = await import("../functions/api/tool-usage.js?isolate=" + ++isolate);
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("visitor-schema.sql", import.meta.url), "utf8"));
  const statements = [];
  const env = {
    TOOL_USAGE: "1",
    VISITORS: {
      prepare(sql) {
        statements.push(sql);
        const statement = db.prepare(sql);
        const bind = (...args) => ({ run: async () => ({ success: true, meta: statement.run(...args) }) });
        return { ...bind(), bind };
      },
    },
  };
  const send = ({ body = valid, headers = {}, method = "POST", path = url } = {}) => {
    const h = new Headers({
      Origin: origin, "Sec-Fetch-Site": "same-origin", "X-Toolkit-Usage": "1", "Content-Type": "application/json",
    });
    for (const [k, v] of Object.entries(headers)) {
      if (v === null) h.delete(k);
      else h.set(k, v);
    }
    const request = new Request(path, { headers: h, method, body, duplex: "half" });
    return onRequest({ request, env });
  };
  return { db, env, statements, send };
}

test("only daily aggregate counts are persisted and the visitor tables remain untouched", async t => {
  let now = Date.parse("2027-01-01T23:59:59.000Z");
  t.mock.method(Date, "now", () => now);
  const { db, send, statements } = await setup(t);
  for (const headers of [{ "CF-Connecting-IP": "192.0.2.1", "User-Agent": "synthetic test" }, { Origin: "null" }]) {
    const r = await send({ headers });
    assert.equal(r.status, 204);
    assert.equal(await r.text(), "");
    assert.match(r.headers.get("Cache-Control"), /no-store/);
    assert.ok(!r.headers.has("Set-Cookie") && !r.headers.has("Access-Control-Allow-Origin"));
  }
  for (const entry of [{ event: "coffee" }, { event: "failure", tool: "merge-pdf" }, { tool: "sign-pdf", event: "download" }]) {
    assert.equal((await send({ body: JSON.stringify(entry) })).status, 204);
  }
  now += 1000;
  assert.equal((await send()).status, 204);
  assert.deepEqual(db.prepare("SELECT * FROM tool_usage_daily ORDER BY day,tool,event").all().map(r => ({ ...r })), [
    { day: "2027-01-01", tool: "", event: "coffee", n: 1 },
    { day: "2027-01-01", tool: "merge-pdf", event: "failure", n: 1 },
    { day: "2027-01-01", tool: "merge-pdf", event: "success", n: 2 },
    { day: "2027-01-01", tool: "sign-pdf", event: "download", n: 1 },
    { day: "2027-01-02", tool: "merge-pdf", event: "success", n: 1 },
  ]);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM presence").get().n, 0);
  assert.equal(db.prepare("SELECT n FROM audience").get().n, 0);
  assert.equal(statements.filter(sql => sql.startsWith("CREATE")).length, 1);
  assert.equal(statements.length, 7);
});

test("all allowed IDs fit the payload limit and can increment with no extra DDL", async t => {
  const { db, send, statements } = await setup(t);
  assert.ok(usageIds.length > 0);
  assert.equal(new Set(usageIds).size, usageIds.length);
  for (const tool of usageIds) {
    assert.match(tool, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal((await send({ body: JSON.stringify({ tool, event: "download" }) })).status, 204, tool);
  }
  assert.equal(db.prepare("SELECT SUM(n) AS total FROM tool_usage_daily").get().total, usageIds.length);
  assert.equal(statements.length, usageIds.length + 1);
});

test("disabled, unbound, preview and non-canonical destinations never touch D1", async t => {
  const { env, send, statements } = await setup(t);
  for (const path of [url + "?private=query", url + "#token", url + "/", origin + "/api/visitors",
    "https://toolkit-preview-7d5.pages.dev/api/tool-usage", url.replace("https:", "http:")]) {
    assert.equal((await send({ path })).status, 404);
  }
  for (const flag of ["0", "", undefined, true]) {
    env.TOOL_USAGE = flag;
    assert.equal((await send()).status, 404);
  }
  env.TOOL_USAGE = "1";
  delete env.VISITORS;
  assert.equal((await send()).status, 404);
  assert.equal(statements.length, 0);
});

test("privacy signals, foreign requests and missing consent headers never touch D1", async t => {
  const { send, statements } = await setup(t);
  for (const method of ["GET", "OPTIONS", "PUT", "DELETE", "HEAD"]) {
    assert.equal((await send({ method, body: null })).status, 403);
  }
  for (const headers of [
    { "Sec-GPC": "1" }, { DNT: "1" }, { Cookie: "session=test" }, { Referer: origin + "/merge-pdf?private" },
    { Authorization: "synthetic" }, { "Sec-Fetch-Site": null }, { "Sec-Fetch-Site": "same-site" },
    { "Sec-Fetch-Site": "cross-site", Origin: "null" }, { Origin: "null", "Sec-Fetch-Site": null },
    { Origin: "https://foreign.invalid" }, { Origin: null }, { "X-Toolkit-Usage": null }, { "X-Toolkit-Usage": "0" },
  ]) assert.equal((await send({ headers })).status, 403);
  assert.equal(statements.length, 0);
});

test("rejects non-allowlisted events, extra data, malformed input and duplicate fields", async t => {
  const { send, statements } = await setup(t);
  for (const body of [
    null, "", "null", "{}", "[]", "[{}]", "12", "x", '{"event":"open","tool":"merge-pdf"}',
    '{"tool":"merge-pdf","event":"coffee"}', '{"event":"coffee","name":"secret"}', '{"event":"failure"}',
    '{"event":"success","tool":"unregistered"}', '{"tool":"merge-pdf","event":"failure","error":"secret"}',
    '{"tool":"secret","tool":"merge-pdf","event":"success"}', '{"tool":"merge-pdf","event":"failure","event":"success"}',
    '{"tool":["merge-pdf"],"event":"success"}', '{"tool":"merge-pdf","event":"success","__proto__":{}}',
    new Uint8Array([255, 255]),
  ]) assert.equal((await send({ body })).status, 400);
  for (const headers of [
    { "Content-Type": null }, { "Content-Type": "text/plain" }, { "Content-Encoding": "gzip" },
    { "Content-Length": "999" }, { "Content-Length": "1" }, { "Content-Length": "invalid" },
  ]) assert.equal((await send({ headers })).status, 400);
  assert.equal(statements.length, 0);
});

test("reads a small split payload and stops oversized streams before accessing D1", async t => {
  const { send, statements } = await setup(t);
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(100)); controller.enqueue(new Uint8Array(29)); },
    cancel() { cancelled = true; },
  });
  assert.equal((await send({ body: stream })).status, 400);
  assert.equal(cancelled, true);
  assert.equal(statements.length, 0);
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(Buffer.from(valid.slice(0, 7)));
      controller.enqueue(Buffer.from(valid.slice(7)));
      controller.close();
    },
  });
  assert.equal((await send({ body, headers: { "Content-Length": String(valid.length) } })).status, 204);
});

test("concurrent increments stop at 20,000 per tool, event and day", async t => {
  const { db, send } = await setup(t);
  assert.equal((await send()).status, 204);
  db.exec("UPDATE tool_usage_daily SET n=19999");
  const statuses = (await Promise.all([send(), send(), send()])).map(r => r.status).sort();
  assert.deepEqual(statuses, [204, 429, 429]);
  assert.equal(db.prepare("SELECT n FROM tool_usage_daily").get().n, 20000);
  assert.equal((await send({ body: '{"tool":"merge-pdf","event":"failure"}' })).status, 204);
});

test("database failures and exhausted quotas return no details and are not retried", async t => {
  const { env, send, statements } = await setup(t);
  const db = env.VISITORS;
  env.VISITORS = { prepare: () => ({ run: async () => ({ success: false }) }) };
  assert.equal((await send()).status, 503);
  env.VISITORS = db;
  assert.equal((await send()).status, 204);
  assert.equal(statements.length, 2);
  let attempts = 0;
  env.VISITORS = { prepare: () => { attempts++; throw Error("D1 quota exhausted"); } };
  const res = await send();
  assert.equal(res.status, 503);
  assert.equal(await res.text(), "");
  assert.equal(attempts, 1);
});
