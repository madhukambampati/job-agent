import { describe, expect, test } from "vitest";
import { tools, DEV_GROUPS, devHowTo } from "../src";
import { META, PREVIEW_PAGES } from "../src/meta";
import { SPECS, type Values } from "../src/specs";

const defaults = (id: string): Values => {
  const m = META.find((x) => x.id === id)!;
  const spec = SPECS[m.of ?? id]!;
  return { ...Object.fromEntries((spec.options ?? []).map((o) => [o.key, o.default])), ...(m.defaults ?? {}) };
};

describe("registry", () => {
  test("every tool has a spec, a unique id, how-to steps and a group", () => {
    const ids = tools.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of META) {
      expect(SPECS[m.of ?? m.id], m.id).toBeDefined();
      expect(devHowTo(m.id)!.length, m.id).toBe(3);
    }
    expect(Object.values(DEV_GROUPS).flat()).toHaveLength(META.filter((m) => !m.of).length + PREVIEW_PAGES.length);
    // Preset defaults name real options.
    for (const m of META.filter((x) => x.defaults)) for (const k of Object.keys(m.defaults!)) expect(SPECS[m.of!]!.options!.some((o) => o.key === k), `${m.id}.${k}`).toBe(true);
  });
});

describe("every tool runs on its example", () => {
  for (const m of META) {
    const spec = SPECS[m.of ?? m.id]!;
    if (spec.input === "file") continue;
    test(m.id, async () => {
      const options = { ...defaults(m.id), key: "k", pass: "correct horse" };
      const sample = typeof spec.sample === "function" ? spec.sample(options) : spec.sample;
      const out = await spec.run({ text: m.sample ?? sample ?? "Secret pass 2026!", text2: spec.second?.sample }, options);
      expect(out.error).toBeUndefined();
      expect(out.text || out.rows?.length || out.table?.rows.length).toBeTruthy();
    });
  }
  test("file checksum compares with the expected value", async () => {
    const bytes = new TextEncoder().encode("abc");
    const ok = await SPECS["file-checksum"]!.run({ text: "", bytes, name: "a.txt" }, { expected: "SHA256: BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD" });
    expect(ok.note).toMatch(/Matches the expected SHA-256/);
    const partial = await SPECS["file-checksum"]!.run({ text: "", bytes, name: "a.txt" }, { expected: "00" });
    expect(partial.note).toContain("complete checksum");
    const bad = await SPECS["file-checksum"]!.run({ text: "", bytes, name: "a.txt" }, { expected: "00".repeat(32) });
    expect(bad.note).toMatch(/Doesn't match/);
  });
  test("random numbers stay in range and respect no-repeats", async () => {
    const out = await SPECS["random-number-generator"]!.run({ text: "" }, { min: 1, max: 6, count: 6, unique: true, sort: true });
    expect(out.text!.split("\n").map(Number)).toEqual([1, 2, 3, 4, 5, 6]);
    await expect(Promise.resolve().then(() => SPECS["random-number-generator"]!.run({ text: "" }, { min: 1, max: 3, count: 4, unique: true, sort: false }))).rejects.toThrow(/only 3/);
  });
});
