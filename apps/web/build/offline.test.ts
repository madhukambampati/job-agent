import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, expect, it, vi } from "vitest";

const source = readFileSync(new URL("../sw/sw-template.js", import.meta.url), "utf8");
type Status = { cached: number; total: number; downloading: boolean; bytes: number };

// Run the actual worker message handlers with a 200 ms cache fill per program file.
function worker(size: number, failOnce?: string, controlled = true, opened?: string[], latency = 200, keywords = "/") {
  vi.useFakeTimers();
  const assets = Array.from({ length: size }, (_, i) => `/assets/${i}.js`);
  const cached = new Set(["/"]);
  const requests: string[] = [];
  const updates: Status[] = [];
  const client = { postMessage: (state: Status) => updates.push(state) };
  const tab = { id: "initial", postMessage: (_request: unknown, [port]: [{ postMessage: (reply: string[]) => void }]) => {
    if (opened) port.postMessage(opened);
  } };
  let install!: (event: { waitUntil: (work: Promise<void>) => void }) => void;
  let activate!: typeof install;
  const skipWaiting = vi.fn();
  let receive!: (event: { data: { type: string; urls?: string[]; claim?: boolean }; source: typeof client; waitUntil: (p: Promise<void>) => void }) => void;
  let active = 0, peak = 0;
  const cache = {
    addAll: async () => { cached.add("/"); },
    keys: async () => [...cached].map(path => ({ url: "https://test.invalid" + path })),
    async add({ path, signal }: { path: string; signal?: AbortSignal }) {
      requests.push(path);
      peak = Math.max(peak, ++active);
      await new Promise(resolve => setTimeout(resolve, latency));
      active--;
      signal?.throwIfAborted();
      if (path === failOnce) {
        failOnce = undefined;
        throw new Error("Interrupted");
      }
      cached.add(path);
    },
  };
  runInNewContext(source, {
    __SHELL__: ["/"], __KEYWORDS__: keywords, __ASSETS__: assets, __SIZES__: assets.map(() => 10), __RELATED__: [],
    URL, AbortController, setTimeout, clearTimeout,
    MessageChannel: class {
      port1 = { onmessage: (_event: { data: string[] }) => {}, close: () => {} };
      port2 = { postMessage: (data: string[]) => this.port1.onmessage({ data }) };
    },
    Request: class {
      constructor(readonly path: string, readonly options: { signal?: AbortSignal }) {}
      get signal() { return this.options.signal; }
    },
    caches: { open: async () => cache, keys: async () => [], delete: async () => true },
    self: {
      registration: { active: controlled },
      skipWaiting,
      clients: {
        claim: async () => { controlled = true; },
        matchAll: async (options?: { includeUncontrolled?: boolean }) => options?.includeUncontrolled ? [tab] : controlled ? [client] : [],
      },
      addEventListener(type: string, handler: typeof receive & typeof install) {
        if (type === "message") receive = handler;
        if (type === "install") install = handler;
        if (type === "activate") activate = handler;
      },
    },
  });
  function send(type: string, urls?: string[], claim = false) {
    let work = Promise.resolve();
    receive({ data: { type, urls, claim }, source: client, waitUntil: p => { work = p; } });
    return work;
  }
  function start() {
    let work = Promise.resolve();
    install({ waitUntil: p => { work = p; } });
    return work;
  }
  function replaceWindow(paths: string[]) {
    opened = paths;
    tab.id = "next";
    let work = Promise.resolve();
    activate({ waitUntil: p => { work = p; } });
    return work;
  }
  return { start, replaceWindow, controlled: () => controlled, skipWaiting, send, requests, updates, peak: () => peak };
}

afterEach(() => { vi.useRealTimers(); });

it("warms the offline header index once with a tool, never for an empty asset list", async () => {
  const sw = worker(4, undefined, false, [], 200, "/assets/3.js");
  await sw.start();
  expect(sw.requests).toEqual([]);
  const warm = sw.send("warm", ["/assets/2.js"]);
  await vi.advanceTimersByTimeAsync(200);
  await warm;
  await sw.send("warm", ["/assets/2.js"]);
  expect(sw.requests).toEqual(["/assets/2.js", "/assets/3.js"]);
});

it("saves the destination assets if navigation replaces the window before activation", async () => {
  const sw = worker(4, undefined, false, ["/assets/1.js"]);
  const install = sw.start();
  await vi.advanceTimersByTimeAsync(200);
  await install;
  const activated = sw.replaceWindow(["/assets/2.js", "/assets/2.js?private", "/other"]);
  await vi.advanceTimersByTimeAsync(100);
  expect(sw.requests).toEqual(["/assets/1.js", "/assets/2.js"]);
  expect(sw.controlled()).toBe(false);
  await vi.advanceTimersByTimeAsync(100);
  await activated;
  expect(sw.controlled()).toBe(true);
});

it("an uncontrolled page that arrives late warms its assets before takeover", async () => {
  const sw = worker(4, undefined, false);
  const response = sw.send("warm", ["/assets/2.js"], true);
  await vi.advanceTimersByTimeAsync(100);
  expect(sw.controlled()).toBe(false);
  await vi.advanceTimersByTimeAsync(100);
  await response;
  expect(sw.controlled()).toBe(true);
  expect(sw.requests).toEqual(["/assets/2.js"]);
});

it("saves only opened build assets before the first worker can activate", async () => {
  const sw = worker(8, undefined, false, ["/assets/1.js", "/assets/1.js", "/assets/4.js", "/assets/2.js?q=private", "/assets/other.js", "/models/test", "https://other.invalid"]);
  const install = sw.start();
  await vi.advanceTimersByTimeAsync(100);
  expect(sw.skipWaiting).not.toHaveBeenCalled();
  expect(sw.requests).toEqual(["/assets/1.js", "/assets/4.js"]);
  await vi.advanceTimersByTimeAsync(100);
  await install;
  expect(sw.skipWaiting).toHaveBeenCalledOnce();
});

it("keeps the shell available if an optional file stalls during install", async () => {
  const sw = worker(8, undefined, false, ["/assets/3.js"], 10_000);
  const install = sw.start();
  await vi.advanceTimersByTimeAsync(2_000);
  expect(sw.skipWaiting).toHaveBeenCalledOnce();
  await install;
  await vi.advanceTimersByTimeAsync(8_000);
  await sw.send("status");
  expect(sw.updates.at(-1)?.cached).toBe(1);
});

it("installs just the shell if a client leaves or opts out of warming", async () => {
  for (const opened of [undefined, []]) {
    const sw = worker(8, undefined, false, opened);
    const install = sw.start();
    await vi.advanceTimersByTimeAsync(500);
    await install;
    expect(sw.skipWaiting).toHaveBeenCalledOnce();
    expect(sw.requests).toEqual([]);
  }
});

it("fills a 468-file offline pack within the existing 60-second wait with bounded concurrency", async () => {
  const sw = worker(467);
  const fill = sw.send("fill");
  await sw.send("fill"); // A second tab must not start a second download.
  await vi.advanceTimersByTimeAsync(60_000);
  expect(sw.updates.at(-1)).toMatchObject({ cached: 468, total: 468, bytes: 0, downloading: false });
  await fill;
  expect(sw.peak()).toBe(4);
  expect(sw.requests).toHaveLength(467);
  expect(sw.updates.some(s => s.downloading && s.cached > 1 && s.cached < s.total)).toBe(true);
});

it("delivers completion to a settings tab that finished navigating after activation", async () => {
  const sw = worker(3, undefined, false);
  const fill = sw.send("fill");
  await vi.advanceTimersByTimeAsync(500);
  await fill;
  expect(sw.updates).toEqual([expect.objectContaining({ cached: 4, total: 4, downloading: false })]);
});

it("stops pending work on cancellation and resumes only missing files after a failure", async () => {
  const sw = worker(20, "/assets/12.js");
  const fill = sw.send("fill");
  await vi.advanceTimersByTimeAsync(250);
  await sw.send("cancel");
  await vi.advanceTimersByTimeAsync(500);
  await fill;
  expect(sw.requests).toHaveLength(8);
  expect(sw.updates.at(-1)).toMatchObject({ cached: 5, bytes: 160, downloading: false });
  const resume = sw.send("fill");
  await vi.advanceTimersByTimeAsync(2_000);
  await resume;
  expect(sw.updates.at(-1)).toMatchObject({ cached: 20, bytes: 10, downloading: false });
  expect(sw.requests.filter(url => url === "/assets/0.js")).toHaveLength(1);
  const retry = sw.send("fill");
  await vi.advanceTimersByTimeAsync(500);
  await retry;
  expect(sw.requests.at(-1)).toBe("/assets/12.js");
  expect(sw.updates.at(-1)).toMatchObject({ cached: 21, bytes: 0, downloading: false });
});

it("saves the opened tool's chunks in bounded batches before an offline reload", async () => {
  const sw = worker(20);
  const warm = sw.send("warm", Array.from({ length: 8 }, (_, i) => `/assets/${i}.js`));
  await vi.advanceTimersByTimeAsync(450);
  expect(sw.peak()).toBe(4);
  expect(sw.updates.at(-1)).toMatchObject({ cached: 9, downloading: false });
  await warm;
});

it("warms only requested program files, once each, without starting a full download", async () => {
  const sw = worker(20);
  const warm = sw.send("warm", ["/", "/assets/2.js", "/assets/2.js", "/assets/3.js?q=private", "/models/test", "https://other.invalid"]);
  await vi.advanceTimersByTimeAsync(1_000);
  await warm;
  expect(sw.requests).toEqual(["/assets/2.js"]);
  expect(sw.updates.at(-1)).toMatchObject({ cached: 2, downloading: false });
});
