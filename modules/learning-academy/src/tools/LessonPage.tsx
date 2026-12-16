import { useState } from "react";
import { Button } from "@platform/ui";
import { courseById } from "../courses";
import { allLessons, lessonKey, neighbours, setLessonDone, setNote, toggleBookmark } from "../engine";
import { setProgress, setRemember, todayYmd, useProgress, useRemember } from "../store";
import { BlockView, card, href, RememberToggle } from "../ui";

/** One lesson with its blocks, completion, bookmark, notes and previous/next links. */
export default function LessonPage({ courseId, lessonId, showLabs }: { courseId: string; lessonId: string; showLabs: boolean }) {
  const c = courseById(courseId);
  const lesson = c && allLessons(c).find((l) => l.id === lessonId);
  const p = useProgress();
  const remember = useRemember();
  const [passed, setPassed] = useState(0);
  if (!c || !lesson) return <p role="alert">This lesson doesn't exist. <a className="underline" href={href("learn")}>See all courses</a>.</p>;
  const key = lessonKey(c.id, lesson.id);
  const done = !!p.completed[key], marked = p.bookmarks.includes(key);
  const nb = neighbours(c, lesson.id);
  return (
    <article className="mx-auto max-w-3xl space-y-4">
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground"><a className="underline" href={href(`learn/${c.id}`)}>{c.title}</a> · {nb.chapter} · {lesson.minutes} min</p>
        <h1 className="font-display text-3xl font-semibold">{lesson.title}</h1>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setProgress((x) => toggleBookmark(x, key))} aria-pressed={marked}>{marked ? "Bookmarked" : "Bookmark"}</Button>
        </div>
      </header>
      <div className="space-y-4 leading-relaxed">{lesson.blocks.map((b, i) =>
        b.t === "lab" && !showLabs ? null : <BlockView key={i} b={b} onExercisePass={() => setPassed((n) => n + 1)} />
      )}</div>
      {passed > 0 && <p className="text-sm text-emerald-700 dark:text-emerald-400">Exercise solved.</p>}
      <section aria-labelledby="ls-notes" className={card}>
        <h2 id="ls-notes" className="font-semibold">My notes</h2>
        <label className="block text-xs font-medium text-muted-foreground" htmlFor="ls-note">Notes for this lesson (included when you download the course notes)</label>
        <textarea id="ls-note" className="h-28 w-full rounded-lg border bg-background p-2 text-sm" value={p.notes[key] ?? ""} onChange={({ target: { value } }) => setProgress(x => setNote(x, key, value))} />
      </section>
      <div className={card}>
        <label className="flex items-center gap-2 font-medium"><input type="checkbox" className="accent-[var(--primary)]" checked={done} onChange={({ target: { checked } }) => setProgress(x => setLessonDone(x, c.id, lesson.id, checked, todayYmd()))} />I've completed this lesson</label>
        <RememberToggle on={remember} set={setRemember} />
      </div>
      <nav aria-label="Lesson navigation" className="flex flex-wrap justify-between gap-2 text-sm">
        {nb.prev ? <a className="underline" href={href(`learn/${c.id}/${nb.prev.id}`)}>← {nb.prev.title}</a> : <a className="underline" href={href(`learn/${c.id}`)}>← Course overview</a>}
        {nb.next ? <a className="underline" href={href(`learn/${c.id}/${nb.next.id}`)}>{nb.next.title} →</a> : <a className="underline" href={href(`learn/${c.id}`)}>Chapter quizzes and final assessment →</a>}
      </nav>
    </article>
  );
}
