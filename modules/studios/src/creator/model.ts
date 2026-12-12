import { channels, hooks, platforms } from "./library";
export const MAX_BYTES = 1_048_576;
export const MAX_POSTS = 366;
export const states = ["Idea", "Draft", "Planned", "Completed"] as const;
export type Post = { title: string; day: string; platform: typeof platforms[number]; status: typeof states[number] };
export type Planner = { version: 1; posts: Post[]; stars: string[] };
export const empty = (): Planner => ({ version: 1, posts: [], stars: [] });
export function today(d = new Date()) {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-");
}
export function validDay(day: string): boolean {
  return /^[1-9]\d{3}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
}
export function decodePlan(text: string): Planner {
  const invalid = () => new Error("Choose a valid Creator Hub plan. Your current plan is unchanged.");
  if (!text || text.length > MAX_BYTES || new TextEncoder().encode(text).length > MAX_BYTES) throw invalid();
  let value;
  try { value = JSON.parse(text); } catch { throw invalid(); }
  if (!value || value.version !== 1 || !Array.isArray(value.posts) || !Array.isArray(value.stars) || value.posts.length > MAX_POSTS || value.stars.length > hooks.length) throw invalid();
  const known = new Set(hooks.map(h => h[0]));
  if (!value.stars.every((id: unknown) => typeof id === "string" && known.has(id)) || new Set(value.stars).size !== value.stars.length) throw invalid();
  const posts = value.posts.map((p: Post) => {
    if (!p || typeof p.title !== "string" || !p.title.trim() || p.title.length > 360 || typeof p.day !== "string" || !validDay(p.day) || !states.includes(p.status) || !platforms.includes(p.platform)) throw invalid();
    return { day: p.day, title: p.title, platform: p.platform, status: p.status };
  });
  return { version: 1, posts, stars: [...value.stars] };
}
export const filterHooks = (query: string, filter: string[], stars: string[] | null, translate: (v: string) => string) =>
  hooks.filter(([id, niche, tone, goal, supported, text]) =>
    (!stars || stars.includes(id)) && (!filter[0] || niche === filter[0]) && (!filter[1] || tone === filter[1]) &&
    (!filter[2] || goal === filter[2]) && (!filter[3] || supported.split(" ").includes(channels[platforms.findIndex(p => p === filter[3])]!)) &&
    [text, translate(text), niche, tone, goal].some(x => x.toLowerCase().includes(query.trim().toLowerCase())));
