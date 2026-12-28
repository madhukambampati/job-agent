import { decodePlan, MAX_POSTS, type Planner } from "./model";

// A new revision identifies a single write, never a device or a user.
// decodePlan strips both fields from the editable plan and its JSON export.
export function storedPlan(plan: Planner, appendBase?: string) {
  const revision = crypto.getRandomValues(new Uint32Array(4)).join("-");
  const parent = appendBase ? JSON.parse(appendBase).revision : undefined;
  const addedTo = appendBase ? (typeof parent === "string" ? parent : "legacy") : undefined;
  return JSON.stringify({ ...plan, revision, addedTo });
}

// WebKit can give successive lock holders the same localStorage snapshot.
// The storage event records the actual overwritten value. Only two explicit
// appends to the same revision may be combined. Never infer an append from
// a changed title, a replacement plan or the length alone.
export function concurrentPosts(previous: string, incoming: string): Planner | null {
  const a = decodePlan(previous), b = decodePlan(incoming);
  const first = JSON.parse(previous), second = JSON.parse(incoming);
  if (!first.addedTo || first.addedTo !== second.addedTo ||
      !first.revision || !second.revision || first.revision === second.revision ||
      !a.posts.length || a.posts.length !== b.posts.length ||
      JSON.stringify(a.stars) !== JSON.stringify(b.stars) ||
      JSON.stringify(a.posts.slice(0, -1)) !== JSON.stringify(b.posts.slice(0, -1))) return null;
  if (a.posts.length >= MAX_POSTS) throw new Error("Calendar is full");
  return { ...a, posts: [...a.posts, b.posts[b.posts.length - 1]!] };
}
