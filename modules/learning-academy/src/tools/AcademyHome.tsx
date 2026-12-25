import { Button, NumberField } from "@platform/ui";
import { TECHVISUAL_URL } from "@platform/techvisual";
import { LABS } from "@platform/techvisual/labs";
import { COURSES, courseById } from "../courses";
import { allLessons, courseMinutes, courseProgress, lessonsThisWeek, nextLesson, streak } from "../engine";
import { resetProgress, setProgress, setRemember, todayYmd, useProgress, useRemember } from "../store";
import { Bar, card, href, RememberToggle } from "../ui";

/** The Academy front page: catalogue, my learning, goals and bookmarks. */
export default function AcademyHome({ showLabs }: { showLabs: boolean }) {
  const p = useProgress();
  const remember = useRemember();
  const today = todayYmd();
  const week = lessonsThisWeek(p, today);
  const bookmarks = p.bookmarks.map((k) => { const [c, l] = k.split("/"); const course = courseById(c); const lesson = course && allLessons(course).find((x) => x.id === l); return course && lesson ? { k, course, lesson } : null; }).filter(Boolean) as { k: string; course: NonNullable<ReturnType<typeof courseById>>; lesson: ReturnType<typeof allLessons>[number] }[];
  return (
    <div className="space-y-6">
      <RememberToggle on={remember} set={setRemember} />
      <section aria-labelledby="ac-courses" className="space-y-3">
        <h2 id="ac-courses" className="text-lg font-semibold">Courses</h2>
        <ul aria-label="Courses" className="grid gap-4 md:grid-cols-2">
          {COURSES.map((c) => {
            const cp = courseProgress(c, p), nx = nextLesson(c, p);
            return (
              <li key={c.id} className={card}>
                <p className="text-xs text-muted-foreground">{c.category} · {c.level} · {c.chapters.length} chapters · about {Math.round(courseMinutes(c) / 5) * 5} minutes of reading</p>
                <h3 className="text-base font-semibold"><a className="hover:underline" href={href(`learn/${c.id}`)}>{c.title}</a></h3>
                <p className="text-sm">{c.summary}</p>
                <Bar pct={cp.pct} label={`${c.title} progress`} />
                <p className="text-xs text-muted-foreground">{cp.done} of {cp.total} lessons done</p>
                {nx && cp.done > 0 && <a className="text-sm font-medium text-primary underline" href={href(`learn/${c.id}/${nx.id}`)}>Continue: {nx.title}</a>}
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-muted-foreground">More courses will be added one at a time, each complete (no placeholder courses). Meanwhile, see the <a className="underline" href={href("learning-resources")}>free learning resources</a> from other organisations.</p>
      </section>
      <section aria-labelledby="ac-labs" className={card}>
        <h2 id="ac-labs" className="text-lg font-semibold">
          {showLabs ? <a href={TECHVISUAL_URL} rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-lg text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">
            TechVisual <span aria-hidden>↗</span>
          </a> : "Practice here in Toolkit"}
        </h2>
        {showLabs && <>
          <p className="text-sm font-medium">Practice here in Toolkit</p>
          <ul className="list-disc space-y-1 ps-5 text-sm">{LABS.map((l) => <li key={l.id}><a className="underline" href={href(`techvisual/${l.id}`)}>{l.title}</a>{p.scores[`lab/${l.id}`] ? ` · quiz best ${p.scores[`lab/${l.id}`].best}%` : ""}</li>)}</ul>
        </>}
        <p className="text-sm"><a className="underline" href={href("code-playground")}>JavaScript playground</a> · <a className="underline" href={href("python-playground")}>Python playground</a> · <a className="underline" href={href("sql-playground")}>SQL playground</a></p>
      </section>
      <section aria-labelledby="ac-me" className={card}>
        <h2 id="ac-me" className="text-lg font-semibold">My learning</h2>
        <dl className="grid gap-3 sm:grid-cols-3">
          <div><dt className="text-xs text-muted-foreground">Lessons in the last 7 days</dt><dd className="text-xl font-semibold tabular-nums">{week}{p.weeklyGoal > 0 && ` of ${p.weeklyGoal}`}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Study streak</dt><dd className="text-xl font-semibold tabular-nums">{streak(p, today)} day{streak(p, today) === 1 ? "" : "s"}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Lessons completed</dt><dd className="text-xl font-semibold tabular-nums">{Object.keys(p.completed).length}</dd></div>
        </dl>
        <NumberField className="max-w-xs" label="Weekly goal (lessons, 0 for none)" value={String(p.weeklyGoal)} onChange={(v) => { const n = Number(v); if (Number.isInteger(n) && n >= 0 && n <= 50) setProgress((x) => ({ ...x, weeklyGoal: n })); }} min={0} max={50} integer />
        {p.weeklyGoal > 0 && <p className="text-sm">{week >= p.weeklyGoal ? "Goal reached for this week." : `${p.weeklyGoal - week} more to reach your goal.`}</p>}
        {bookmarks.length > 0 && (<><h3 className="font-semibold">Bookmarks</h3><ul aria-label="Bookmarks" className="list-disc ps-5 text-sm">{bookmarks.map((b) => <li key={b.k}><a className="underline" href={href(`learn/${b.course.id}/${b.lesson.id}`)}>{b.lesson.title}</a> ({b.course.title})</li>)}</ul></>)}
        {p.history.length > 0 && (<details><summary className="cursor-pointer text-sm font-medium">Study history ({p.history.length})</summary><ol className="mt-2 max-h-48 overflow-auto text-sm">{p.history.slice(0, 50).map((h, i) => <li key={i}>{h.at}: {h.what === "lesson" ? "completed" : "quiz"} {h.key}</li>)}</ol></details>)}
        <Button variant="ghost" onClick={() => { if (window.confirm("Delete all learning progress, scores, notes and bookmarks?")) resetProgress(); }}>Delete my progress</Button>
      </section>
    </div>
  );
}
