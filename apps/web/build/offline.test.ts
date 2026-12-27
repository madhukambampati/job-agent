import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, expect, it, vi } from "vitest";

const source = readFileSync(new URL("../sw/sw-template.js", import.meta.url), "utf8");
type Status = { cached: number; total: number; downloading: boolean; bytes: number };

// Run the actual worker message handlers with a 200 ms cache fill per program file.
function worker(size: number, failOnce?: string, controlled = true) {
  vi.useFakeTimers();
  const assets = Array.from({ length: size }, (_, i) => `/assets/${i}.js`);
  const cached = new Set(["/"]);
  const requests: string[] = [];
  const updates: Status[] = [];
  const client = { postMessage: (state: Status) => updates.push(state) };
  let receive!: (event: { data: { type: string; urls?: string[] }; source: typeof client; waitUntil: (p: Promise<void>) => void }) => void;
  let active = 0, peak = 0;
  const cache = {
    keys: async () => [...cached].map(path => ({ url: "https://test.invalid" + path })),
    async add({ path, signal }: { path: string; signal?: AbortSignal }) {
      requests.push(path);
      peak = Math.max(peak, ++active);
      await new Promise(resolve => setTimeout(resolve, 200));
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
    __SHELL__: ["/"], __ASSETS__: assets, __SIZES__: assets.map(() => 10),
    URL, AbortController,
    Request: class {
      constructor(readonly path: string, readonly options: { signal?: AbortSignal }) {}
      get signal() { return this.options.signal; }
    },
    caches: { open: async () => cache },
    self: {
      clients: {
        claim: async () => { controlled = true; },
        matchAll: async () => controlled ? [client] : [],
      },
      addEventListener(type: string, handler: typeof receive) { if (type === "message") receive = handler; },
    },
  });
  function send(type: string, urls?: string[]) {
    let work = Promise.resolve();
    receive({ data: { type, urls }, source: client, waitUntil: p => { work = p; } });
    return work;
  }
  return { send, requests, updates, peak: () => peak };
}

afterEach(() => { vi.useRealTimers(); });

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
