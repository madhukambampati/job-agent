import { test, expect } from "vitest";
import { hooks, scripts, platforms, channels } from "../src/creator/library";
import { decodePlan, empty, filterHooks, validDay } from "../src/creator/model";

test("prompts have unique stable keys, copy and real platform tags", () => {
  for (const col of [0, 5]) expect(new Set(hooks.map(h => h[col])).size).toBe(hooks.length);
  for (const h of hooks) for (const tag of h[4].split(" ")) expect(channels).toContain(tag);
  expect(scripts.every(s => s[1] > 0 && s.slice(2).length === 4)).toBe(true);
});
test("search combines all four filters, language and favorites", () => {
  const id = hooks[0]![0];
  expect(filterHooks("నమూనా", ["craft","Curious","Demonstrate", platforms[0]], [id], () => "నమూనా")).toEqual([hooks[0]]);
  expect(filterHooks("", ["craft","Curious","Demonstrate", platforms[3]], [id], s => s)).toEqual([]);
  expect(filterHooks("PAN.", [], null, s => s).length).toBeGreaterThan(0);
});
test("plan validation is bounded, reads plain data and checks real calendar dates", () => {
  const post = { day: "2028-02-29", title: "<script>test</script>", status: "Draft", platform: "Instagram" };
  const valid = { ...empty(), stars: [hooks[0]![0]], posts: [post] };
  expect(decodePlan(JSON.stringify(valid))).toEqual(valid);
  expect(validDay("2027-02-29")).toBe(false);
  for (const bad of [null, {}, { ...valid, version: 2 }, { ...valid, stars: ["missing"] }, { ...valid, posts: Array(367).fill(post) }, ...[{title:""}, {day:"2026-02-30"}, {status:"Posted"}, {platform:"elsewhere"}].map(p => ({ ...valid, posts:[{...post,...p}] }))]) expect(() => decodePlan(JSON.stringify(bad))).toThrow();
  expect(() => decodePlan("{")).toThrow();
});
