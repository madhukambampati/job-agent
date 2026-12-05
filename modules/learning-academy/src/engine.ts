/** Learning progress logic. Pure functions over a plain state object (D-057). */
import type { Course, Lesson } from "./types";

export interface Score { best: number; last: number; at: string }
export interface Progress {
  enrolled: string[];
  /** "course/lesson" → completion date (YYYY-MM-DD) */
  completed: Record<string, string>;
  /** "course/chapter" or "course/final" or "lab/<id>" → percentage */
  scores: Record<string, Score>;
  bookmarks: string[];
  notes: Record<string, string>;
  history: { at: string; key: string; what: "lesson" | "quiz" }[];
  /** Lessons per week the learner aims for (0 = no goal). */
  weeklyGoal: number;
  /** course id → project step indexes done */
  projects: Record<string, number[]>;
}

export const EMPTY: Progress = { enrolled: [], completed: {}, scores: {}, bookmarks: [], notes: {}, history: [], weeklyGoal: 0, projects: {} };
export const PASS_MARK = 70;
const MAX_HISTORY = 300;

export const lessonKey = (c: string, l: string) => `${c}/${l}`;
export const allLessons = (c: Course): Lesson[] => c.chapters.flatMap((ch) => ch.lessons);
export const courseMinutes = (c: Course) => allLessons(c).reduce((n, l) => n + l.minutes, 0);

export function normalise(raw: unknown): Progress {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Progress>;
  return {
    enrolled: Array.isArray(r.enrolled) ? r.enrolled.filter((x) => typeof x === "string") : [],
    completed: r.completed && typeof r.completed === "object" ? r.completed : {},
    scores: r.scores && typeof r.scores === "object" ? r.scores : {},
    bookmarks: Array.isArray(r.bookmarks) ? r.bookmarks.filter((x) => typeof x === "string") : [],
    notes: r.notes && typeof r.notes === "object" ? r.notes : {},
    history: Array.isArray(r.history) ? r.history.slice(0, MAX_HISTORY) : [],
    weeklyGoal: typeof r.weeklyGoal === "number" && r.weeklyGoal >= 0 && r.weeklyGoal <= 50 ? r.weeklyGoal : 0,
    projects: r.projects && typeof r.projects === "object" ? r.projects : {},
  };
}

export function enroll(p: Progress, courseId: string): Progress {
  return p.enrolled.includes(courseId) ? p : { ...p, enrolled: [...p.enrolled, courseId] };
}

export function setLessonDone(p: Progress, courseId: string, lessonId: string, done: boolean, today: string): Progress {
  const k = lessonKey(courseId, lessonId);
  const completed = { ...p.completed };
  if (done) { if (completed[k]) return p; completed[k] = today; } else { if (!completed[k]) return p; delete completed[k]; }
  const history = done ? [{ at: today, key: k, what: "lesson" as const }, ...p.history].slice(0, MAX_HISTORY) : p.history;
  return { ...enroll(p, courseId), completed, history };
}

export function recordScore(p: Progress, key: string, pct: number, today: string): Progress {
  const prev = p.scores[key];
  const s: Score = { best: Math.max(prev?.best ?? 0, pct), last: pct, at: today };
  return { ...p, scores: { ...p.scores, [key]: s }, history: [{ at: today, key, what: "quiz" as const }, ...p.history].slice(0, MAX_HISTORY) };
}

export function toggleBookmark(p: Progress, key: string): Progress {
  return { ...p, bookmarks: p.bookmarks.includes(key) ? p.bookmarks.filter((b) => b !== key) : [...p.bookmarks, key] };
}

export function setNote(p: Progress, key: string, text: string): Progress {
  const notes = { ...p.notes };
  if (text.trim()) notes[key] = text.slice(0, 20000); else delete notes[key];
  return { ...p, notes };
}

export function toggleProjectStep(p: Progress, courseId: string, step: number): Progress {
  const cur = p.projects[courseId] ?? [];
  const next = cur.includes(step) ? cur.filter((s) => s !== step) : [...cur, step].sort((a, b) => a - b);
  return { ...p, projects: { ...p.projects, [courseId]: next } };
}

export function courseProgress(c: Course, p: Progress): { done: number; total: number; pct: number } {
  const ls = allLessons(c);
  const done = ls.filter((l) => p.completed[lessonKey(c.id, l.id)]).length;
  return { done, total: ls.length, pct: ls.length ? Math.round((done / ls.length) * 100) : 0 };
}

export function nextLesson(c: Course, p: Progress): Lesson | undefined {
  return allLessons(c).find((l) => !p.completed[lessonKey(c.id, l.id)]);
}

export function neighbours(c: Course, lessonId: string): { prev?: Lesson; next?: Lesson; chapter?: string } {
  const ls = allLessons(c);
  const i = ls.findIndex((l) => l.id === lessonId);
  return { prev: ls[i - 1], next: i >= 0 ? ls[i + 1] : undefined, chapter: c.chapters.find((ch) => ch.lessons.some((l) => l.id === lessonId))?.title };
}

/** A completion record needs every lesson done and the final assessment passed (best score). */
export function certificateStatus(c: Course, p: Progress): { eligible: boolean; missing: string[]; score?: number } {
  const missing: string[] = [];
  const cp = courseProgress(c, p);
  if (cp.done < cp.total) missing.push(`Complete all lessons (${cp.done} of ${cp.total} done).`);
  const f = p.scores[`${c.id}/final`];
  if (!f) missing.push(`Take the final assessment (pass mark ${PASS_MARK}%).`);
  else if (f.best < PASS_MARK) missing.push(`Score at least ${PASS_MARK}% in the final assessment (best so far ${f.best}%).`);
  return { eligible: missing.length === 0, missing, score: f?.best };
}

/** Lessons completed in the 7 days ending `today` (inclusive). */
export function lessonsThisWeek(p: Progress, today: string): number {
  const end = Date.parse(today + "T00:00:00Z");
  return Object.values(p.completed).filter((d) => { const t = Date.parse(d + "T00:00:00Z"); return t <= end && t > end - 7 * 86_400_000; }).length;
}

/** Consecutive days, ending today or yesterday, with at least one lesson or quiz. */
export function streak(p: Progress, today: string): number {
  const days = new Set(p.history.map((h) => h.at));
  let t = Date.parse(today + "T00:00:00Z");
  const fmt = (x: number) => new Date(x).toISOString().slice(0, 10);
  if (!days.has(fmt(t))) t -= 86_400_000;
  let n = 0;
  while (days.has(fmt(t))) { n++; t -= 86_400_000; }
  return n;
}

const strip = (s: string) => s.replace(/\*\*/g, "");

/** The course as Markdown notes, with the learner's own notes if given. */
export function courseNotesMarkdown(c: Course, notes: Record<string, string> = {}): string {
  const out: string[] = [`# ${c.title}`, "", c.summary, "", "## Objectives", ...c.objectives.map((o) => `- ${o}`), ""];
  for (const ch of c.chapters) {
    out.push(`## ${ch.title}`, "");
    for (const l of ch.lessons) {
      out.push(`### ${l.title}`, "");
      for (const b of l.blocks) {
        if (b.t === "p" || b.t === "note") out.push(strip(b.text), "");
        else if (b.t === "h") out.push(`#### ${b.text}`, "");
        else if (b.t === "list") out.push(...b.items.map((x, i) => `${b.ordered ? `${i + 1}.` : "-"} ${strip(x)}`), "");
        else if (b.t === "code") out.push(...(b.caption ? [`*${b.caption}*`, ""] : []), "```", b.code, "```", "");
        else if (b.t === "example") out.push(`> **${b.title}.** ${strip(b.text)}`, "");
      }
      const mine = notes[lessonKey(c.id, l.id)];
      if (mine) out.push("**My notes**", "", mine, "");
    }
  }
  out.push("## Interview questions", "", ...c.interview.flatMap((q) => [`**${q.q}**`, "", q.a, ""]), "## References", "", ...c.references.map((r) => `- [${r.title}](${r.url})`), "");
  return out.join("\n");
}
