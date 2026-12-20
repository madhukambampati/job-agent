import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { onRequest } from "../functions/api/visitors.js";

const origin = "https://toolkit-ondevice.pages.dev";
function setup() {
  const db = new DatabaseSync(":memory:");
  const sql = readFileSync(new URL("visitor-schema.sql", import.meta.url), "utf8");
  db.exec(sql);
  db.exec(sql);
  const env = {
    VITE_VISITORS: "1", VISITOR_KEY: "x".repeat(32),
    VISITORS: {
      prepare: q => ({ bind: (...args) => () => db.prepare(q).all(...args) }),
      batch: async queries => queries.map(query => ({ success: true, results: query() })),
    },
  };
  function call(ip = "192.0.2.88", headers = {}, path = "/api/visitors", method = "POST", body = null) {
    const request = new Request(origin + path, { method, body, headers: {
      Origin: origin, "X-Toolkit-Visitors": "visit", "CF-Connecting-IP": ip, ...headers,
    } });
    return onRequest({ request, env });
  }
  return { db, env, call, read: async (...args) => (await call(...args)).json() };
}

test("repeated requests on one network count once, different networks add visitors", async () => {
  const { read, db } = setup();
  assert.deepEqual(await read(), { monthly: 1, live: 1 });
  assert.deepEqual(await read(), { monthly: 1, live: 1 });
  assert.deepEqual(await read("2001:db8::2"), { monthly: 2, live: 2 });
  const data = db.prepare("SELECT * FROM presence").all();
  assert.equal(data.length, 2);
  assert.deepEqual(Object.keys(data[0]), ["slot", "seen"]);
  assert.ok(data.every(r => Number.isInteger(r.slot) && Number.isInteger(r.seen)));
});

test("rolling windows exclude the exact five minute and 30 day boundaries", async t => {
  t.mock.method(Date, "now", () => 1_800_000_000_000);
  const { read, db } = setup();
  const totals = () => read(undefined, { "X-Toolkit-Visitors": "read" });
  await read();
  db.exec("UPDATE presence SET seen=seen-299");
  assert.deepEqual(await totals(), { monthly: 1, live: 1 });
  db.exec("UPDATE presence SET seen=seen-1");
  assert.deepEqual(await totals(), { monthly: 1, live: 0 });
  assert.deepEqual(await read(), { monthly: 1, live: 1 });
  db.exec("UPDATE presence SET seen=seen-2591999");
  assert.deepEqual(await totals(), { monthly: 1, live: 0 });
  db.exec("UPDATE presence SET seen=seen-1");
  assert.deepEqual(await totals(), { monthly: 0, live: 0 });
  assert.equal(db.prepare("SELECT COUNT(*) n FROM presence").get().n, 0);
});

test("privacy signals, readers and crawlers leave no entry", async () => {
  const { read } = setup();
  for (const headers of [{ "Sec-GPC": "1" }, { DNT: "1" }, { "X-Toolkit-Visitors": "read" }, { "User-Agent": "Googlebot" }]) {
    assert.deepEqual(await read(undefined, headers), { monthly: 0, live: 0 });
  }
});

test("an empty streamed POST counts, including Content-Length zero", async () => {
  const { read } = setup();
  const zero = await read(undefined, { "Content-Length": "0" }, undefined, "POST", "");
  assert.deepEqual(zero, { monthly: 1, live: 1 });
  const noLength = await read("192.0.2.92", {}, undefined, "POST", new Uint8Array());
  assert.deepEqual(noLength, { monthly: 2, live: 2 });
});

test("foreign origins, unknown requests and nonempty bodies get no data", async () => {
  const { call, db } = setup();
  for (const args of [[{ Origin: "https://example.org" }], [{ "X-Toolkit-Visitors": "other" }], [{}, "/api/visitors?file=a"], [{}, undefined, "GET"], [{}, undefined, "POST", "x"]]) {
    assert.equal((await call(undefined, ...args)).status, 204);
  }
  assert.equal(db.prepare("SELECT COUNT(*) n FROM presence").get().n, 0);
});

test("no public caching, cookies or internal details, even on database failure", async () => {
  const { call, env } = setup();
  const res = await call();
  assert.ok(res.headers.get("cache-control").includes("no-store"));
  assert.equal(res.headers.has("set-cookie"), false);
  assert.equal(res.headers.has("access-control-allow-origin"), false);
  env.VISITORS.batch = async () => { throw new Error("database unavailable"); };
  const err = await call();
  assert.equal(err.status, 204);
  assert.equal(await err.text(), "");
  delete env.VISITORS;
  assert.equal((await call()).status, 204);
});

test("disabled without a production activation switch or separate secret", async () => {
  const { env, call } = setup();
  env.VITE_VISITORS = "0";
  assert.equal((await call()).status, 204);
  env.VITE_VISITORS = "1";
  delete env.VISITOR_KEY;
  assert.equal((await call()).status, 204);
});
