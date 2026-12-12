import { Month } from "./Month";
import { useState } from "react";
import { useLocale } from "@platform/i18n/react";
import { Button, inputClass, OutputFile, readTextFile, SendTo, useToolText } from "@platform/ui";
import { decodePlan, MAX_BYTES, MAX_POSTS, states, today, validDay, type Planner, type Post } from "./model";
import { platforms } from "./library";

const storageKey = "studio.creator.planner";
function initial() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) return { data: decodePlan(saved), keep: true, error: "" };
  } catch {
    return { data: null, keep: false, error: "The saved plan is unavailable. It has not been replaced." };
  }
  return { data: null, keep: false, error: "" };
}
export function usePlanner() {
  const tx = useToolText();
  const [saved] = useState(initial);
  const [plan, set] = useState<Planner>(saved.data ?? { version: 1, posts: [], stars: [] });
  const [remember, setRemember] = useState(saved.keep);
  const [storageWarning, warn] = useState(saved.error);
  function change(next: Planner, keep = remember) {
    if (keep || remember) {
      try {
        if (keep) {
          const raw = localStorage.getItem(storageKey);
          if (raw !== null && (!remember || JSON.stringify(decodePlan(raw)) !== JSON.stringify(decodePlan(JSON.stringify(plan))))) {
            if (!confirm(tx("A different plan exists on this device. Replace it?"))) return;
          }
          localStorage.setItem(storageKey, JSON.stringify(next));
        } else localStorage.removeItem(storageKey);
        setRemember(keep); warn("");
      } catch {
        warn("Could not update device storage. Export a copy before leaving.");
        set(next);
        return;
      }
    }
    set(next);
  }
  return { plan, change, remember, storageWarning };
}

export function Calendar({ store, idea, platform }: { store: ReturnType<typeof usePlanner>; idea: string; platform?:Post["platform"] }) {
  const { plan, change } = store, tx = useToolText(), { locale } = useLocale();
  const blank = (): Post => ({ title: "", day: today(), platform: platforms[0], status: "Idea" });
  const [draft, write] = useState<Post>(blank);
  const [index, edit] = useState(-1);
  const [pending, review] = useState<Planner | null>(null);
  const [error, fail] = useState("");
  const [snapshot, setSnapshot] = useState<Planner | null>(null);
  const file = snapshot === plan ? new File([JSON.stringify(plan)],"creator-plan.json",{type:"application/json"}) : null;
  const reset = () => { edit(-1); write(blank()); fail(""); };
  async function load(f: File) {
    fail(""); review(null);
    try { review(decodePlan(await readTextFile(f, MAX_BYTES))); }
    catch { fail("Choose a valid Creator Hub plan. Your current plan is unchanged."); }
  }
  const sorted = plan.posts.map((post, i) => ({ post, i })).sort((a,b) => a.post.day.localeCompare(b.post.day));
  return <div className="space-y-5">
    <p className="text-sm text-muted-foreground">{tx("Plan up to 366 posts. Dates are reminders for you. Nothing is published or scheduled automatically.")}</p>
    <Month key={validDay(draft.day)?draft.day.slice(0,7):"draft"} posts={plan.posts} value={draft.day} pick={day=>write({...draft,day})}/>
    <form className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={e => {
      e.preventDefault();
      if (!draft.title.trim() || !validDay(draft.day)) { fail("Enter a post title and a valid date."); return; }
      if (index < 0 && plan.posts.length >= MAX_POSTS) { fail("This plan is full. Remove a post before adding another."); return; }
      const posts = plan.posts.slice();
      posts[index < 0 ? posts.length : index] = { ...draft, title: draft.title.trim() };
      change({ ...plan, posts }); setSnapshot(null); reset();
    }}>
      <label className="block text-sm font-medium sm:col-span-2 lg:col-span-3">{tx("Post title")}<input dir="auto" required className={inputClass} maxLength={360} value={draft.title} onChange={e => write({ ...draft, title: e.target.value })} /></label>
      <label className="min-w-0 text-sm">{tx("Planned date")}<input type="date" className={inputClass} required value={draft.day} onChange={e => write({ ...draft, day: e.target.value })} /></label>
      <label className="text-sm">{tx("Platform")}<select className={inputClass} value={draft.platform} onChange={e => write({ ...draft, platform: e.target.value as Post["platform"] })}>{platforms.map(p => <option key={p}>{p}</option>)}</select></label>
      <label className="text-sm">{tx("Status")}<select className={inputClass} value={draft.status} onChange={e => write({ ...draft, status: e.target.value as Post["status"] })}>{states.map(s => <option key={s} value={s}>{tx(s)}</option>)}</select></label>
      <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3"><Button type="submit" variant="primary">{tx(index < 0 ? "Add post" : "Update post")}</Button>
        {idea && <Button onClick={() => write({ ...draft, title: idea.slice(0,360), platform:platform??draft.platform })}>{tx("Use current idea")}</Button>}
        {index >= 0 && <Button onClick={reset}>{tx("Cancel")}</Button>}
      </div>
    </form>
    {error && <p role="alert" className="text-destructive">{tx(error)}</p>}
    <ul className="divide-y">{sorted.map(({post, i}) => <li key={i} className="flex flex-wrap items-center gap-2 py-3">
      <div className="min-w-36 flex-1"><time className="text-xs font-semibold text-primary" dateTime={post.day}>{new Intl.DateTimeFormat(locale,{ dateStyle:"medium", timeZone:"UTC" }).format(new Date(post.day))}</time>
        <p className="font-medium [overflow-wrap:anywhere]" dir="auto">{post.title}</p>
        <p className="text-sm text-muted-foreground">{post.platform} · {tx(post.status)}</p></div>
      <Button aria-label={tx("{action}: {name}", {action:tx("Edit"), name: post.title})} onClick={() => { write(post); edit(i); }}>{tx("Edit")}</Button>
      <Button aria-label={tx("{action}: {name}", {action:tx("Remove"), name:post.title})} onClick={() => {
        if (!confirm(tx("Remove this planned post?"))) return;
        change({ ...plan, posts: plan.posts.filter((_,j) => j !== i) }); setSnapshot(null); reset();
      }}>{tx("Remove")}</Button>
    </li>)}</ul>
    <div className="flex flex-wrap gap-3">
      <Button disabled={!plan.posts.length && !plan.stars.length} onClick={() => setSnapshot(plan)}>{tx("Export calendar and favorites")}</Button>
      <label className="block min-w-0 text-sm">{tx("Import plan (JSON, up to 1 MB)")}<input className="block min-h-11 max-w-full py-2" disabled={!!pending} type="file" accept=".json,application/json" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void load(f); }} /></label>
    </div>
    {pending && <section className="space-y-3 rounded-xl border p-4">
      <p role="status">{tx("Replace the current calendar and favorites with {posts} posts and {stars} favorites?", { posts: pending.posts.length, stars: pending.stars.length })}</p>
      <Button onClick={() => { change(pending); review(null); setSnapshot(null); reset(); }}>{tx("Replace plan")}</Button> <Button onClick={() => review(null)}>{tx("Cancel")}</Button>
    </section>}
    {file && <><OutputFile name={file.name} blob={file} /><SendTo files={[file]} /></>}
  </div>;
}
