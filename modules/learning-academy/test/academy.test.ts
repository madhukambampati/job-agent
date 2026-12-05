import { describe, expect, it } from "vitest";
import { COURSES } from "../src/courses";
import { allLessons, certificateStatus, courseNotesMarkdown, courseProgress, EMPTY, lessonsThisWeek, nextLesson, normalise, recordScore, setLessonDone, setNote, streak, toggleBookmark, toggleProjectStep } from "../src/engine";
import { LEARN_RESOURCES } from "../src/resources";
import { tools } from "../src/index";
import type { Block } from "../src/types";

const exercises = COURSES.flatMap((c) => allLessons(c).flatMap((l) => l.blocks.filter((b): b is Extract<Block, { t: "exercise" }> => b.t === "exercise").map((b) => ({ id: `${c.id}/${l.id}`, b }))));

/** Reference solutions, inserted where the starter says "// your code here". */
const SOLUTIONS: Record<string, string> = {
  "how-the-web-works/methods-and-status": "if (!Number.isInteger(code) || code < 100 || code > 599) return \"invalid\"; return [\"\", \"informational\", \"success\", \"redirect\", \"client error\", \"server error\"][Math.floor(code / 100)];",
  "how-the-web-works/rest-and-json": "for (const t of JSON.parse(raw).filter((t) => !t.done)) console.log(t.title);",
  "how-the-web-works/testing-apis": "if (!(Number.isInteger(t.id) && t.id > 0)) problems.push(\"id must be a positive integer\"); if (!(typeof t.title === \"string\" && t.title.trim() !== \"\")) problems.push(\"title must be a non-empty string\"); if (typeof t.done !== \"boolean\") problems.push(\"done must be true or false\");",
  "software-testing-fundamentals/partitions-and-boundaries": "return [min - 1, min, max, max + 1];",
  "software-testing-fundamentals/tables-and-states": "const m = { placed: { pay: \"paid\", cancel: \"cancelled\" }, paid: { ship: \"shipped\", cancel: \"cancelled\" }, shipped: { deliver: \"delivered\" } }; return m[state]?.[event] ?? \"invalid\";",
  "software-testing-fundamentals/automation": "if (actual === expected) console.log(\"PASS \" + name); else console.log(\"FAIL \" + name + \": expected \" + expected + \", got \" + actual);",
};

function run(code: string): string {
  const out: string[] = [];
  const log = (...a: unknown[]) => out.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" "));
  new Function("console", code)({ log });
  return out.join("\n");
}

describe("course content", () => {
  it("has unique ids, valid answers and complete structure", () => {
    const ids = new Set<string>();
    for (const c of COURSES) {
      expect(c.objectives.length).toBeGreaterThan(2);
      expect(c.final.length).toBeGreaterThanOrEqual(8);
      expect(c.project.steps.length).toBeGreaterThan(3);
      expect(c.interview.length).toBeGreaterThan(2);
      for (const r of c.references) expect(r.url).toMatch(/^https:\/\//);
      const qs = [...c.final, ...c.chapters.flatMap((ch) => ch.quiz), ...allLessons(c).flatMap((l) => l.blocks.flatMap((b) => (b.t === "check" ? [b.q] : [])))];
      for (const q of qs) {
        expect(ids.has(`${c.id}:${q.id}`), q.id).toBe(false);
        ids.add(`${c.id}:${q.id}`);
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(q.answer).toBeLessThan(q.options.length);
        expect(new Set(q.options).size).toBe(q.options.length);
      }
      for (const ch of c.chapters) expect(ch.quiz.length).toBeGreaterThanOrEqual(3);
      expect(new Set(allLessons(c).map((l) => l.id)).size).toBe(allLessons(c).length);
    }
  });
  it("every exercise's expected output is produced by a reference solution", () => {
    expect(exercises.map((e) => e.id).sort()).toEqual(Object.keys(SOLUTIONS).sort());
    for (const { id, b } of exercises) {
      expect(b.starter).toContain("// your code here");
      expect(run(b.starter.replace("// your code here", SOLUTIONS[id])), id).toBe(b.expected);
    }
  });
  it("the starter code alone does not already pass", () => {
    for (const { id, b } of exercises) { let out = ""; try { out = run(b.starter); } catch { /* fine */ } expect(out, id).not.toBe(b.expected); }
  });
});

describe("progress", () => {
  const c = COURSES[0];
  it("completes lessons, enrols, and finds the next lesson", () => {
    let p = setLessonDone(EMPTY, c.id, allLessons(c)[0].id, true, "2026-12-05");
    expect(p.enrolled).toEqual([c.id]);
    expect(courseProgress(c, p)).toMatchObject({ done: 1, total: allLessons(c).length });
    expect(nextLesson(c, p)!.id).toBe(allLessons(c)[1].id);
    p = setLessonDone(p, c.id, allLessons(c)[0].id, false, "2026-12-05");
    expect(courseProgress(c, p).done).toBe(0);
  });
  it("keeps the best score and the last score", () => {
    let p = recordScore(EMPTY, "x/final", 80, "2026-12-01");
    p = recordScore(p, "x/final", 50, "2026-12-02");
    expect(p.scores["x/final"]).toEqual({ best: 80, last: 50, at: "2026-12-02" });
  });
  it("certificate needs all lessons and a passing final", () => {
    let p = EMPTY;
    expect(certificateStatus(c, p).eligible).toBe(false);
    for (const l of allLessons(c)) p = setLessonDone(p, c.id, l.id, true, "2026-12-05");
    expect(certificateStatus(c, p).missing).toEqual(["Take the final assessment (pass mark 70%)."]);
    p = recordScore(p, `${c.id}/final`, 62, "2026-12-05");
    expect(certificateStatus(c, p).eligible).toBe(false);
    p = recordScore(p, `${c.id}/final`, 75, "2026-12-05");
    expect(certificateStatus(c, p)).toEqual({ eligible: true, missing: [], score: 75 });
  });
  it("weekly count, streak, bookmarks, notes, project steps", () => {
    let p = setLessonDone(EMPTY, c.id, "urls-and-dns", true, "2026-12-03");
    p = setLessonDone(p, c.id, "tcp-tls-http", true, "2026-12-04");
    p = setLessonDone(p, c.id, "methods-and-status", true, "2026-11-20");
    expect(lessonsThisWeek(p, "2026-12-05")).toBe(2);
    expect(streak(p, "2026-12-05")).toBe(2);
    expect(streak(p, "2026-12-08")).toBe(0);
    p = toggleBookmark(toggleBookmark(p, "a/b"), "a/c");
    expect(toggleBookmark(p, "a/b").bookmarks).toEqual(["a/c"]);
    p = setNote(p, "a/b", "hello");
    expect(setNote(p, "a/b", "  ").notes).toEqual({});
    expect(toggleProjectStep(toggleProjectStep(p, "x", 2), "x", 0).projects.x).toEqual([0, 2]);
  });
  it("normalises damaged saved data", () => {
    expect(normalise(null)).toEqual(EMPTY);
    expect(normalise({ enrolled: [1, "a"], weeklyGoal: 900 })).toMatchObject({ enrolled: ["a"], weeklyGoal: 0 });
  });
  it("notes include headings, code and the learner's notes", () => {
    const md = courseNotesMarkdown(c, { [`${c.id}/urls-and-dns`]: "Remember TTL" });
    expect(md).toContain(`# ${c.title}`);
    expect(md).toContain("### URLs and DNS");
    expect(md).toContain("GET /cart HTTP/1.1");
    expect(md).toContain("Remember TTL");
    expect(md).not.toContain("**URL**"); // bold markers stripped from paragraphs
  });
});

describe("directory and registry", () => {
  it("resources are https with dates", () => {
    for (const r of LEARN_RESOURCES) { expect(r.url).toMatch(/^https:\/\//); expect(r.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/); }
    expect(tools.map((t) => t.route)).toEqual(["/learn", "/learning-resources"]);
  });
});
