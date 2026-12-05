import type { RegexRequest, RegexResponse } from "./engine";

export const DEFAULT_TIMEOUT_MS = 1500;

/**
 * Runs regexes in a dedicated worker. If a run exceeds the time limit (for example a
 * catastrophic-backtracking pattern such as (a+)+$), the worker is terminated and replaced,
 * so the page stays responsive. Only the latest request is answered; older ones are dropped.
 */
export class RegexRunner {
  private worker: Worker | null = null;
  private seq = 0;
  private pending: { id: number; resolve: (r: RegexResponse) => void; timer: ReturnType<typeof setTimeout> } | null = null;

  constructor(private timeoutMs = DEFAULT_TIMEOUT_MS) {}

  private spawn(): Worker {
    const w = new Worker(new URL("./regex.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<{ id: number; res: RegexResponse }>) => {
      if (this.pending && e.data.id === this.pending.id) {
        clearTimeout(this.pending.timer);
        const { resolve } = this.pending;
        this.pending = null;
        resolve(e.data.res);
      }
    };
    w.onerror = (e) => {
      e.preventDefault();
      this.settle({ ok: false, error: "The regex worker failed. Try again." }, true);
    };
    return w;
  }

  private settle(res: RegexResponse, restart: boolean) {
    if (this.pending) {
      clearTimeout(this.pending.timer);
      this.pending.resolve(res);
      this.pending = null;
    }
    if (restart) {
      this.worker?.terminate();
      this.worker = null;
    }
  }

  run(req: RegexRequest): Promise<RegexResponse> {
    if (typeof Worker === "undefined") {
      return Promise.resolve({ ok: false, error: "This browser cannot run Web Workers, which the regex tester needs to stay responsive." });
    }
    // A newer request supersedes the older one. If the old one is still running, it may be
    // stuck, so restart the worker rather than queueing behind it.
    if (this.pending) this.settle({ ok: false, error: "superseded" }, true);
    this.worker ??= this.spawn();
    const id = ++this.seq;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.settle({ ok: false, error: `Stopped after ${this.timeoutMs / 1000} s. The pattern is too slow on this text, which usually means catastrophic backtracking (for example nested quantifiers like (a+)+). Simplify the pattern or the text.` }, true);
      }, this.timeoutMs);
      this.pending = { id, resolve, timer };
      this.worker!.postMessage({ id, req });
    });
  }

  dispose() {
    this.settle({ ok: false, error: "disposed" }, true);
  }
}
