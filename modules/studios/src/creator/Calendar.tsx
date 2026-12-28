import { Month } from "./Month";
import { useState } from "react";
import type { usePlanner } from "./usePlanner";
import { useLocale } from "@platform/i18n/react";
import { Button, inputClass, OutputFile, readTextFile, SendTo, ToolText, useToolText } from "@platform/ui";
import { decodePlan, MAX_BYTES, MAX_POSTS, states, today, validDay, type Planner, type Post } from "./model";
import { platforms } from "./library";

// Version 1 plans have no post IDs. An index alone could target a different
// post after a removal, so verify the original fields as well.
type Target = { index: number; original: Post };
function matches(plan: Planner, { index, original }: Target) {
  const post = plan.posts[index];
  return post?.day === original.day && post.title === original.title &&
    post.platform === original.platform && post.status === original.status;
}

export function Calendar({ store, idea, platform }: { store: ReturnType<typeof usePlanner>; idea: string; platform?:Post["platform"] }) {
  const { plan, change, saving } = store, tx = useToolText(), { locale } = useLocale();
  const blank = (): Post => ({ title: "", day: today(), platform: platforms[0], status: "Idea" });
  const [draft, write] = useState<Post>(blank);
  const [editing, edit] = useState<Target | null>(null);
  const [pending, review] = useState<{ plan: Planner; original: Planner } | null>(null);
  const [error, fail] = useState("");
  const [snapshot, setSnapshot] = useState<Planner | null>(null);
  const file = snapshot === plan ? new File([JSON.stringify(plan)],"creator-plan.json",{type:"application/json"}) : null;
  const reset = () => { edit(null); write(blank()); fail(""); };
  const [clears, setClears] = useState(store.clears);
  if (clears !== store.clears) {
    setClears(store.clears);
    review(null);
    setSnapshot(null);
    // Remove an old saved post from the editor. Keep independently typed drafts.
    if (editing) {
      edit(null);
      write(draft.title === editing.original.title ? blank() : { ...blank(), title: draft.title });
    }
  }
  async function load(f: File) {
    fail(""); review(null);
    try { review({ plan: decodePlan(await readTextFile(f, MAX_BYTES)), original: plan }); }
    catch { fail("Choose a valid Creator Hub plan. Your current plan is unchanged."); }
  }
  const sorted = plan.posts.map((post, i) => ({ post, i })).sort((a,b) => a.post.day.localeCompare(b.post.day));
  return <fieldset disabled={saving} className="min-w-0 space-y-5">
    <p className="text-sm text-muted-foreground">{tx("Plan up to 366 posts. Dates are reminders for you. Nothing is published or scheduled automatically.")}</p>
    <Month key={validDay(draft.day)?draft.day.slice(0,7):"draft"} posts={plan.posts} value={draft.day} pick={day=>write({...draft,day})}/>
    <form className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={async e => {
      e.preventDefault();
      if (!draft.title.trim() || !validDay(draft.day)) { fail("Enter a post title and a valid date."); return; }
      const saved = await change(current => {
        if (editing && !matches(current, editing)) {
          edit(null);
          fail("This post changed or was removed in another tab. Your draft is still here. Review it before adding it as a new post.");
          return null;
        }
        if (!editing && current.posts.length >= MAX_POSTS) {
          fail("This plan is full. Remove a post before adding another.");
          return null;
        }
        const posts = current.posts.slice();
        posts[editing?.index ?? posts.length] = { day: draft.day, title: draft.title.trim(), platform: draft.platform, status: draft.status };
        return { ...current, posts };
      }, { append: !editing });
      if (saved) reset();
    }}>
      <label className="block text-sm font-medium sm:col-span-2 lg:col-span-3">{tx("Post title")}<input dir="auto" required className={inputClass} maxLength={360} value={draft.title} onChange={e => write({ ...draft, title: e.target.value })} /></label>
      <label className="min-w-0 text-sm">{tx("Planned date")}<input type="date" className={inputClass} required value={draft.day} onChange={e => write({ ...draft, day: e.target.value })} /></label>
      <label className="text-sm">{tx("Platform")}<select className={inputClass} value={draft.platform} onChange={e => write({ ...draft, platform: e.target.value as Post["platform"] })}>{platforms.map(p => <option key={p}>{p}</option>)}</select></label>
      <label className="text-sm">{tx("Status")}<select className={inputClass} value={draft.status} onChange={e => write({ ...draft, status: e.target.value as Post["status"] })}>{states.map(s => <option key={s} value={s}>{tx(s)}</option>)}</select></label>
      <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3"><Button type="submit" variant="primary">{tx(!editing ? "Add post" : "Update post")}</Button>
        {idea && <Button onClick={() => write({ ...draft, title: idea.slice(0,360), platform:platform??draft.platform })}>{tx("Use current idea")}</Button>}
        {editing && <Button onClick={reset}>{tx("Cancel")}</Button>}
      </div>
    </form>
    {error && <p role="alert" className="text-destructive"><ToolText text={error} /></p>}
    <ul className="divide-y">{sorted.map(({post, i}) => <li key={i} className="flex flex-wrap items-center gap-2 py-3">
      <div className="min-w-36 flex-1"><time className="text-xs font-semibold text-primary" dateTime={post.day}>{new Intl.DateTimeFormat(locale,{ dateStyle:"medium", timeZone:"UTC" }).format(new Date(post.day))}</time>
        <p className="font-medium [overflow-wrap:anywhere]" dir="auto">{post.title}</p>
        <p className="text-sm text-muted-foreground">{post.platform} · {tx(post.status)}</p></div>
      <Button aria-label={tx("{action}: {name}", {action:tx("Edit"), name: post.title})} onClick={() => { write(post); edit({ index: i, original: post }); fail(""); }}>{tx("Edit")}</Button>
      <Button aria-label={tx("{action}: {name}", {action:tx("Remove"), name:post.title})} onClick={() => {
        if (!confirm(tx("Remove this planned post?"))) return;
        void change(current => {
          if (!matches(current, { index: i, original: post })) {
            fail("This post changed in another tab. Review the calendar before removing it.");
            return null;
          }
          return { ...current, posts: current.posts.filter((_,j) => j !== i) };
        }).then(saved => {
          if (!saved || !editing) return;
          if (i === editing.index) reset();
          else if (i < editing.index) edit({ ...editing, index: editing.index - 1 });
        });
      }}>{tx("Remove")}</Button>
    </li>)}</ul>
    <div className="flex flex-wrap gap-3">
      <Button disabled={!plan.posts.length && !plan.stars.length} onClick={() => setSnapshot(plan)}>{tx("Export calendar and favorites")}</Button>
      <label className="block min-w-0 text-sm">{tx("Import plan (JSON, up to 1 MB)")}<input className="block min-h-11 max-w-full py-2" disabled={!!pending} type="file" accept=".json,application/json" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void load(f); }} /></label>
    </div>
    {pending && <section className="space-y-3 rounded-xl border p-4">
      <p role="status">{tx("Replace the current calendar and favorites with {posts} posts and {stars} favorites?", { posts: pending.plan.posts.length, stars: pending.plan.stars.length })}</p>
      <Button onClick={async () => {
        const saved = await change(current => {
          if (JSON.stringify(current) !== JSON.stringify(pending.original) &&
              !confirm(tx("A different plan exists on this device. Replace it?"))) return null;
          return pending.plan;
        });
        if (saved) { review(null); reset(); }
      }}>{tx("Replace plan")}</Button> <Button onClick={() => review(null)}>{tx("Cancel")}</Button>
    </section>}
    {file && <><OutputFile name={file.name} blob={file} /><SendTo files={[file]} /></>}
  </fieldset>;
}
