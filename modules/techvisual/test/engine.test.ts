import { describe, expect, it } from "vitest";
import { failNode, newCluster, recoverNode, requestSteps, scale, tick, tokenize, trainBpe, TOY_CORPUS, healNow } from "../src/engine";

const base = { cached: false, https: true, failure: "none", recover: false } as const;

describe("web request steps", () => {
  it("full lookup over HTTPS ends in 200", () => {
    const s = requestSteps(base);
    expect(s.filter((h) => h.kind === "dns")).toHaveLength(8);
    expect(s.some((h) => h.kind === "tls")).toBe(true);
    expect(s.at(-1)!.label).toMatch(/^200 OK/);
  });
  it("a cached answer skips root, TLD and authoritative servers; HTTP skips TLS", () => {
    const s = requestSteps({ ...base, cached: true, https: false });
    expect(s.some((h) => ["root", "tld", "auth"].includes(h.to))).toBe(false);
    expect(s.some((h) => h.kind === "tls")).toBe(false);
    expect(s.find((h) => h.kind === "tcp")!.caption).toContain("port 80");
  });
  it("NXDOMAIN stops before any connection unless recovering", () => {
    const s = requestSteps({ ...base, failure: "nxdomain" });
    expect(s.at(-1)!.kind).toBe("error");
    expect(s.some((h) => h.to === "server")).toBe(false);
    const r = requestSteps({ ...base, failure: "nxdomain", recover: true });
    expect(r.at(-1)!.label).toMatch(/^200/);
  });
  it("503 then a retry", () => {
    expect(requestSteps({ ...base, failure: "server-503" }).at(-1)!.label).toMatch(/^503/);
    const r = requestSteps({ ...base, failure: "server-503", recover: true });
    expect(r.map((h) => h.label)).toContain("GET / (retry)");
    expect(r.at(-1)!.label).toMatch(/^200/);
  });
});

describe("simulated cluster", () => {
  it("spreads replicas and balances requests round-robin", () => {
    let c = newCluster(3, 3);
    expect(new Set(c.pods.map((p) => p.node)).size).toBe(3);
    c = tick(c, 9);
    expect(c.pods.map((p) => p.served)).toEqual([3, 3, 3]);
  });
  it("a node failure loses its pod; the controller replaces it on a healthy node, ready next tick", () => {
    let c = failNode(newCluster(3, 3), "node-2", true);
    expect(c.pods).toHaveLength(3);
    expect(c.pods.some((p) => p.node === "node-2")).toBe(false);
    const fresh = c.pods.find((p) => p.state === "starting")!;
    expect(fresh).toBeDefined();
    c = tick(c, 3);
    expect(c.pods.every((p) => p.state === "ready")).toBe(true);
  });
  it("without healing, capacity stays lower; with no nodes, requests fail", () => {
    let c = failNode(newCluster(3, 3), "node-1", false);
    expect(c.pods).toHaveLength(2);
    c = healNow(c);
    expect(c.pods).toHaveLength(3);
    c = failNode(failNode(failNode(c, "node-1", true), "node-2", true), "node-3", true);
    c = tick(c, 5);
    expect(c.dropped).toBe(5);
    c = recoverNode(c, "node-1");
    c = tick(healNow(c), 0);
    expect(c.pods.filter((p) => p.state === "ready")).toHaveLength(3);
  });
  it("scales within bounds", () => {
    expect(scale(newCluster(), 5).pods).toHaveLength(5);
    expect(scale(newCluster(), 50).desired).toBe(12);
    expect(scale(newCluster(), 1).pods).toHaveLength(1);
  });
});

describe("toy tokenizer", () => {
  it("is deterministic and merges frequent pieces", () => {
    const a = trainBpe(TOY_CORPUS, 40), b = trainBpe(TOY_CORPUS, 40);
    expect(a).toEqual(b);
    expect(a.merges.length).toBe(30); // stops when no pair repeats
    expect(tokenize(a, "reading").map((x) => x.text)).toEqual(["rea", "d", "ing"]);
    const t = tokenize(a, "the cat");
    expect(t.map((x) => x.text)).toEqual(["the", "cat"]);
  });
  it("unknown words fall back to smaller pieces; same text gets the same id", () => {
    const bpe = trainBpe(TOY_CORPUS, 40);
    const t = tokenize(bpe, "zebra zebra");
    expect(t.length).toBeGreaterThan(2);
    const first = t.filter((x) => x.word === 0).map((x) => x.id), second = t.filter((x) => x.word === 1).map((x) => x.id);
    expect(first).toEqual(second);
    expect(tokenize(trainBpe(TOY_CORPUS, 0), "cat").map((x) => x.text)).toEqual(["c", "a", "t"]);
  });
});
