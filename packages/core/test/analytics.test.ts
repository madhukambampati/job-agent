import { describe, expect, it, vi } from "vitest";
import { analyticsEvents, createUsage } from "../src/analytics";
import { cloudEndpoint, umamiUsage } from "../src/umami";

const tool = { id: "merge-pdf", route: "/merge-pdf", status: "available" };
const website = "11111111-2222-4333-8444-555555555555";
const config = { enabled: "1", endpoint: cloudEndpoint, website };
const gates = { hostname: "example.invalid", production: true, approved: true, consent: () => true,
  optedOut: () => false, automated: false, online: () => true };
const tick = () => Promise.resolve();
describe("optional usage", () => {
  it("fails closed on incomplete configuration, private deployments and unreviewed processing", () => {
    for (const change of [{ enabled: "0" }, { enabled: "" }, { website: undefined }, { endpoint: undefined },
      { website: "secret" }, { events: "unknown" }, { endpoint: cloudEndpoint + "?secret" }, { endpoint: "https://example.invalid" }]) {
      expect(umamiUsage([tool], { ...config, ...change }, gates)).toBeUndefined();
    }
    for (const change of [{ production: false }, { automated: true }, { approved: false }]) {
      expect(umamiUsage([tool], config, { ...gates, ...change })).toBeUndefined();
    }
  });
  it("rejects invalid and duplicate registrations and ignores inactive tools", () => {
    for (const entry of [tool, { ...tool, id: "hello@example.com" }, { ...tool, route: "/file?q" }]) {
      expect(() => createUsage([tool, entry], gates.online, vi.fn())).toThrow();
    }
    const emit = vi.fn();
    const u = createUsage([{ ...tool, status: "planned" }], gates.online, emit);
    u.trackPageView(tool.route);
    u.trackToolSuccess(tool.id, {});
    expect(emit).not.toHaveBeenCalled();
  });
  it("drops late callbacks on a round trip and deduplicates one visit, operation and click", () => {
    const emit = vi.fn();
    const u = createUsage([tool], gates.online, emit);
    u.trackPageView("/merge-pdf?email=secret#token");
    u.trackPageView("/merge-pdf/");
    u.trackToolOpen(tool.id);
    const op = u.beginToolOperation();
    op.success(); op.success(); op.failure();
    const next = u.beginToolOperation();
    next.failure(); next.success();
    const stale = u.beginToolOperation();
    const click = {};
    u.trackDownload(tool.id, click); u.trackDownload(tool.id, click);
    u.trackShare(tool.id, {}); u.trackCoffeeClick({});
    u.trackToolSuccess("secret", {});
    u.trackPageView("/private/filename.pdf");
    u.trackPageView(tool.route);
    stale.success(); stale.download();
    expect(emit.mock.calls.map(c => c[0])).toEqual(["pageview", "tool_open", "tool_success", "tool_failure",
      "tool_download", "tool_share", "coffee_click", "pageview", "tool_open"]);
    expect(JSON.stringify(emit.mock.calls)).not.toMatch(/email|secret|filename/);
  });
  it("deduplicates auto-downloads independently of results and ignores operations started offline", () => {
    const emit = vi.fn();
    let online = true;
    const u = createUsage([tool], () => online, emit);
    u.trackPageView(tool.route);
    online = false;
    const ignored = u.beginToolOperation();
    online = true;
    ignored.success(); ignored.download();
    for (let i = 0; i < 2; i++) {
      const op = u.beginToolOperation();
      op.download(); op.success(); op.download();
    }
    expect(emit.mock.calls.map(c => c[0])).toEqual(["pageview", "tool_open",
      "tool_download", "tool_success", "tool_download", "tool_success"]);
  });
  it("sends only success by default and no credentials, referrer or extra fields", async () => {
    const transport = vi.fn(async () => {});
    const u = umamiUsage([tool], config, gates, transport)!;
    u.trackPageView(tool.route + "?secret#password");
    u.beginToolOperation().success(); u.trackDownload(); u.beginToolOperation().failure();
    expect(transport).not.toHaveBeenCalled();
    await tick();
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport).toHaveBeenCalledWith(cloudEndpoint, expect.objectContaining({
      credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", cache: "no-store",
      body: JSON.stringify({ type: "event", payload: { website, hostname: gates.hostname, url: tool.route, name: "tool_success" } }),
    }));
  });
  it("makes each event optional, with one static tool field at most", async () => {
    for (const key of analyticsEvents) {
      const sent: string[] = [];
      const u = umamiUsage([tool], { ...config, events: key, toolProperty: "1" }, gates,
        async (_, init) => { sent.push(String(init.body)); })!;
      u.trackPageView(tool.route); u.trackCoffeeClick({}); u.trackDownload();
      u.trackShare(tool.id, {}); u.beginToolOperation().success(); u.beginToolOperation().failure();
      await tick();
      expect(sent).toHaveLength(1);
      const data = JSON.parse(sent[0]).payload;
      expect(data.name ?? "pageview").toBe(key);
      expect(data.data).toEqual(key.startsWith("tool_") ? { tool: tool.id } : undefined);
    }
  });
  it("never replays offline, revoked or unconsented actions, even if state changes", async () => {
    let online = false, consent = false, denied = false;
    const transport = vi.fn(async () => { throw Error("blocked"); });
    const u = umamiUsage([tool], config, { ...gates, online: () => online, consent: () => consent, optedOut: () => denied }, transport)!;
    u.trackPageView(tool.route);
    u.beginToolOperation().success(); online = true;
    u.beginToolOperation().success(); consent = true;
    u.beginToolOperation().success(); denied = true;
    await tick(); denied = false; await tick();
    expect(transport).not.toHaveBeenCalled();
    u.beginToolOperation().success();
    await tick(); await tick();
    expect(transport).toHaveBeenCalledTimes(1);
  });
});
