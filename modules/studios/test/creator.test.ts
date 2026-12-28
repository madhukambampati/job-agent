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

import { brandScript, discover, goals, ideas, industries, matchHooks, type Translate } from "../src/creator/brief";
const t:Translate=(s,vars)=>s.replace(/\{(\w+)\}/g,(_,key)=>String(vars?.[key]??""));

test("every combination of industry, editorial objective and platform has a compatible original opening",()=>{
  expect(hooks).toHaveLength(182);
  expect(new Set(hooks.map(h=>h[5].trim().toLowerCase().replace(/\W/g,""))).size).toBe(hooks.length);
  for(const niche of industries) for(const platform of platforms) for(const goal of goals){
    const b={niche,goal,platform,audience:"People on trains",product:"Coffee mug"};
    const group=matchHooks(b,t);
    expect(group.length).toBeGreaterThan(0);
    expect(group.every(h=>h[1]===niche && h[3]===goal && h[4].split(" ").includes(channels[platforms.indexOf(platform)]))).toBe(true);
    const script=brandScript(b,ideas(b,t)[0]!,group[0]![5],t);
    expect(script).toHaveLength(4);
    expect(script.join(" ")).toContain(b.audience);
    expect(script.join(" ")).toContain(b.product);
    expect(script.join(" ")).not.toContain("{product}");
  }
});
test("exploration filters localized hooks, retains old favorites and never overwrites library text",()=>{
  const first=hooks[0]!;
  const edited=(s:string)=>s===first[5]?"Idea nueva":s;
  expect(discover("nueva",[],null,edited,null)).toEqual([first]);
  expect(discover("",[],[first[0]],t,null)).toEqual([first]);
  expect(discover("windmill harbor",[],null,t,null,{[first[0]]:"My harbor windmill"})).toEqual([first]);
  expect(hooks[0]![5]).toContain("made twice");
  expect(decodePlan(JSON.stringify({...empty(),stars:hooks.map(h=>h[0])})).stars.length).toBe(hooks.length);
});

test("each translated library has distinct searchable hooks and preserves editable blanks", async () => {
  const { default: rows } = await import("../../../scripts/i18n/tool-phrases.json");
  const catalogue = new Map(rows.map(row => [row[0],row]));
  for (let i = 1; i <= 4; i++) {
    const local: Translate = key => catalogue.get(key)?.[i] ?? key;
    const lines = hooks.map(h => local(h[5]));
    expect(new Set(lines).size).toBe(hooks.length);
    for (const hook of hooks) {
      const text = local(hook[5]);
      expect(text.trim()).not.toBe("");
      expect(text).not.toBe(hook[5]);
      expect(text.match(/\[[^\]]+\]/g)?.length ?? 0).toBe(hook[5].match(/\[[^\]]+\]/g)?.length ?? 0);
      expect(discover(text, [], null, local, null)).toContain(hook);
    }
  }
});

import { concurrentPosts, storedPlan } from "../src/creator/calendarStorage";

test("only independent additions to the same saved calendar can merge", () => {
  const post = { day: "2028-02-29", title: "Seed", status: "Draft", platform: "Instagram" } as const;
  const base = { ...empty(), stars: [hooks[0]![0]], posts: [post] };
  for (const parent of [JSON.stringify(base), storedPlan(base)]) {
    const first = { ...post, title: "First" };
    const second = { ...post, title: "Second" };
    const a = storedPlan({ ...base, posts: [post, first] }, parent);
    const b = storedPlan({ ...base, posts: [post, second] }, parent);
    const merged = { ...base, posts: [post, first, second] };
    expect(concurrentPosts(a, b)).toEqual(merged);
    expect(decodePlan(storedPlan(merged))).toEqual(merged);
    expect(concurrentPosts(a, storedPlan(decodePlan(a), parent))?.posts).toEqual([post, first, first]);
    expect(concurrentPosts(a, a)).toBeNull();
    expect(concurrentPosts(a, storedPlan(decodePlan(b)))).toBeNull();
    expect(concurrentPosts(a, storedPlan(decodePlan(b), storedPlan(base)))).toBeNull();
    expect(concurrentPosts(a, storedPlan({ ...base, posts: [second, post] }, parent))).toBeNull();
    expect(concurrentPosts(a, storedPlan({ ...base, stars: [], posts: [post, second] }, parent))).toBeNull();
    expect(concurrentPosts(a, storedPlan(empty()))).toBeNull();
  }
});
