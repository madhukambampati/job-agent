/**
 * Student calculations. Grading differs between institutions, so nothing here assumes a scale:
 * the user's own grade-point table, weights and attendance rule drive every result.
 */

export interface ScaleRow { grade: string; points: number }

/** A starting table that the user edits. Labelled in the UI as an example, not a standard. */
export const EXAMPLE_SCALES: Record<string, { label: string; rows: ScaleRow[] }> = {
  "letter-4": { label: "Letter grades on a 4-point scale (example)", rows: [
    { grade: "A", points: 4 }, { grade: "A-", points: 3.7 }, { grade: "B+", points: 3.3 }, { grade: "B", points: 3 }, { grade: "B-", points: 2.7 },
    { grade: "C+", points: 2.3 }, { grade: "C", points: 2 }, { grade: "D", points: 1 }, { grade: "F", points: 0 }] },
  "points-10": { label: "Grade points on a 10-point scale (example)", rows: [
    { grade: "O", points: 10 }, { grade: "A+", points: 9 }, { grade: "A", points: 8 }, { grade: "B+", points: 7 }, { grade: "B", points: 6 },
    { grade: "C", points: 5 }, { grade: "P", points: 4 }, { grade: "F", points: 0 }] },
  custom: { label: "My own scale", rows: [] },
};

export interface Course { name: string; credits: number; grade: string }

const gradeKey = (label: string) => label.trim().toUpperCase();

export function hasDuplicateGrades(scale: ScaleRow[]): boolean {
  const labels = scale.map((row) => gradeKey(row.grade)).filter(Boolean);
  return new Set(labels).size !== labels.length;
}

/** Credit-weighted GPA. Courses with an unknown grade or no credits are returned in `skipped`. */
export function gpa(courses: Course[], scale: ScaleRow[]): { gpa: number | null; credits: number; qualityPoints: number; skipped: number[] } {
  if (hasDuplicateGrades(scale) || scale.some((r) => !Number.isFinite(r.points) || r.points < 0)) return { gpa: null, credits: 0, qualityPoints: 0, skipped: courses.map((_, i) => i) };
  const map = new Map(scale.filter((r) => r.grade.trim()).map((r) => [gradeKey(r.grade), r.points]));
  let credits = 0, qp = 0;
  const skipped: number[] = [];
  courses.forEach((c, i) => {
    const pts = map.get(gradeKey(c.grade));
    if (pts === undefined || !Number.isFinite(c.credits) || !(c.credits > 0)) { skipped.push(i); return; }
    credits += c.credits;
    qp += c.credits * pts;
  });
  return { gpa: credits ? qp / credits : null, credits, qualityPoints: qp, skipped };
}

/** Cumulative GPA from term GPAs weighted by each term's credits. */
export function cgpa(terms: { gpa: number; credits: number }[]): number | null {
  const c = terms.reduce((s, t) => s + t.credits, 0);
  return c > 0 ? terms.reduce((s, t) => s + t.gpa * t.credits, 0) / c : null;
}

export interface Component { name: string; weight: number; score: number | null }

/**
 * Weighted course grade. `current` is the grade over the components already marked;
 * `needed` is the average required on the unmarked ones to reach `target` (null when none are left).
 */
export function weightedGrade(components: Component[], target?: number) {
  const total = components.reduce((s, c) => s + c.weight, 0);
  const done = components.filter((c) => c.score !== null);
  const doneW = done.reduce((s, c) => s + c.weight, 0);
  const earned = done.reduce((s, c) => s + c.weight * (c.score as number), 0);
  const current = doneW ? earned / doneW : null;
  const leftW = total - doneW;
  const needed = target !== undefined && leftW > 0 ? (target * total - earned) / leftW : null;
  return { totalWeight: total, current, secured: total ? earned / total : 0, needed, finalIfPerfect: total ? (earned + leftW * 100) / total : 0 };
}

/**
 * Attendance against a minimum percentage: how many classes in a row must be attended to reach it,
 * or how many can be missed while staying at or above it.
 */
export function attendance(attended: number, held: number, minPct: number) {
  if (held < attended) throw new RangeError("Attended can't be more than the classes held.");
  if (held <= 0) throw new RangeError("No classes have been held yet.");
  const pct = (attended / held) * 100;
  const m = minPct / 100;
  let mustAttend = 0, canMiss = 0;
  if (pct < minPct) {
    if (m >= 1) mustAttend = Infinity;
    else mustAttend = Math.ceil((m * held - attended) / (1 - m) - 1e-9);
  } else if (m > 0) {
    canMiss = Math.floor(attended / m - held + 1e-9);
  } else canMiss = Infinity;
  return { pct, mustAttend: Math.max(0, mustAttend), canMiss: Math.max(0, canMiss) };
}

// ---- Flashcards (Leitner boxes) ----------------------------------------------------

export interface Card { id: string; front: string; back: string; box: number; due: number }
export const BOX_DAYS = [0, 1, 3, 7, 14, 30];
const DAY = 86_400_000;

/** Right answers move a card up a box (seen less often); a wrong answer sends it back to box 0. */
export function review(card: Card, correct: boolean, now = Date.now()): Card {
  const box = correct ? Math.min(card.box + 1, BOX_DAYS.length - 1) : 0;
  return { ...card, box, due: now + BOX_DAYS[box] * DAY };
}

export function dueCards(cards: Card[], now = Date.now()): Card[] {
  return cards.filter((c) => c.due <= now).sort((a, b) => a.box - b.box || a.due - b.due);
}

// Only this exact header opts a deck into the extended TSV format. Ordinary
// question/answer TSV and CSV (including answers with commas) stay compatible.
const DECK_HEADER = "Question\tAnswer\tReview box\tDue (Unix ms)";

function tsvCell(text: string, schedule: boolean): string {
  const clean = schedule
    ? text.replace(/\\/g, "\\\\").replace(/\t/g, "\\t").replace(/\r/g, "\\r").replace(/\n/g, "\\n")
    : text.replace(/[\t\r\n]/g, " ");
  // Keep formula-like text literal in spreadsheets. Escape apostrophes too
  // so restoring a progress export removes only our own prefix.
  return /^[\s\p{Cc}\p{Cf}]*[=+\-@＝＋－＠"']/u.test(clean) ? "'" + clean : clean;
}

function readTsvCell(text: string): string {
  return text.replace(/^'/, "").replace(/\\([\\trn])/g, (_, c: string) =>
    c === "n" ? "\n" : c === "r" ? "\r" : c === "t" ? "\t" : "\\");
}

/** Read legacy question/answer decks and Toolkit TSV decks with a review schedule. */
export function parseCards(text: string, makeId: () => string): { cards: Card[]; bad: number[] } {
  const cards: Card[] = [];
  const bad: number[] = [];
  const lines = text.replace(/^\uFEFF/, "").replace(/\r/g, "").split("\n");
  const schedule = lines[0] === DECK_HEADER;
  lines.forEach((line, i) => {
    if (!line.trim() || (schedule && i === 0)) return;
    if (schedule) {
      const fields = line.split("\t");
      const front = readTsvCell(fields[0] ?? ""), back = readTsvCell(fields[1] ?? "");
      const box = Number(fields[2]) - 1, due = Number(fields[3]);
      if (fields.length !== 4 || !front.trim() || !back.trim() || front.length > 1000 || back.length > 4000 ||
        !Number.isInteger(box) || box < 0 || box >= BOX_DAYS.length ||
        !/^\d+$/.test(fields[3]!) || !Number.isSafeInteger(due) || due > 8.64e15) {
        bad.push(i + 1);
      } else {
        cards.push({ id: makeId(), front, back, box, due });
      }
      return;
    }
    const cells = line.includes("\t") ? line.split("\t") : csvCells(line);
    const [front, back] = [cells[0]?.trim() ?? "", cells.slice(1).join(", ").trim()];
    if (!front || !back || front.length > 1000 || back.length > 4000) { bad.push(i + 1); return; }
    cards.push({ id: makeId(), front, back, box: 0, due: 0 });
  });
  return { cards, bad };
}

function csvCells(line: string): string[] {
  const out: string[] = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

export function cardsToTsv(cards: Card[], schedule = true): string {
  const lines = cards.map(c => {
    const cells = [tsvCell(c.front, schedule), tsvCell(c.back, schedule)];
    if (schedule) cells.push(String(c.box + 1), String(c.due));
    return cells.join("\t");
  });
  if (schedule) lines.unshift(DECK_HEADER);
  return lines.join("\n");
}

// ---- Pomodoro ----------------------------------------------------------------------

export type Phase = "focus" | "short" | "long";

/** The phase after `phase`, given how many focus sessions have been completed so far. */
export function nextPhase(phase: Phase, completedFocus: number, longEvery: number): Phase {
  if (phase !== "focus") return "focus";
  return completedFocus > 0 && completedFocus % longEvery === 0 ? "long" : "short";
}

export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

// ---- Citations ---------------------------------------------------------------------

export type SourceType = "book" | "article" | "website";
export type Style = "apa" | "mla";

export interface Person { given: string; family: string }
export interface Source {
  type: SourceType;
  authors: Person[];
  title: string;
  year?: string;
  month?: string;
  day?: string;
  /** Book publisher or website name. */
  publisher?: string;
  edition?: string;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  doi?: string;
  url?: string;
  accessed?: string;
}

const initials = (given: string) => given.split(/[\s-]+/).filter(Boolean).map((g) => `${g[0].toUpperCase()}.`).join(" ");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MLA_MONTHS = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."];
const end = (s: string) => (/[.?!]$/.test(s) ? s : `${s}.`);
const doiUrl = (d: string) => (/^https?:\/\//i.test(d) ? d : `https://doi.org/${d.replace(/^doi:\s*/i, "")}`);

/**
 * Sentence case for APA titles: the first word and the first word after a colon are capitalised;
 * words typed with capitals inside them (DNA, iPhone, JavaScript) are kept. Proper nouns can't be
 * detected, so the UI asks the user to check them.
 */
export function sentenceCase(t: string): string {
  let first = true;
  return t.split(/(\s+)/).map((w) => {
    if (!/\S/.test(w)) return w;
    const letters = w.replace(/[^\p{L}]/gu, "");
    const keep = /\p{Lu}/u.test(letters.slice(1));
    const out = keep ? w : first ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase();
    first = /[:?!]$/.test(w);
    return out;
  }).join("");
}

const TITLE_SMALL = new Set(["a", "an", "the", "and", "but", "or", "nor", "for", "so", "yet", "as", "at", "by", "in", "of", "off", "on", "per", "to", "up", "via"]);
/** Title case for MLA. */
export function titleCase(t: string): string {
  const words = t.split(/(\s+)/);
  const idx = words.map((w, i) => (/\S/.test(w) ? i : -1)).filter((i) => i >= 0);
  return words.map((w, i) => {
    if (!/\S/.test(w)) return w;
    if (/^[A-Z0-9]{2,}/.test(w)) return w;
    const lower = w.toLowerCase();
    const edge = i === idx[0] || i === idx[idx.length - 1] || /:$/.test(words[i - 2] ?? "");
    return !edge && TITLE_SMALL.has(lower) ? lower : lower[0].toUpperCase() + lower.slice(1);
  }).join("");
}

function apaAuthors(a: Person[]): string {
  const names = a.filter((p) => p.family.trim()).map((p) => `${p.family.trim()}${p.given.trim() ? `, ${initials(p.given)}` : ""}`);
  if (!names.length) return "";
  if (names.length === 1) return names[0];
  if (names.length <= 20) return `${names.slice(0, -1).join(", ")}, & ${names[names.length - 1]}`;
  return `${names.slice(0, 19).join(", ")}, . . . ${names[names.length - 1]}`;
}

function mlaAuthors(a: Person[]): string {
  const p = a.filter((x) => x.family.trim());
  if (!p.length) return "";
  const first = `${p[0].family.trim()}${p[0].given.trim() ? `, ${p[0].given.trim()}` : ""}`;
  if (p.length === 1) return first;
  if (p.length === 2) return `${first}, and ${p[1].given.trim() ? `${p[1].given.trim()} ` : ""}${p[1].family.trim()}`;
  return `${first}, et al`;
}

export interface Formatted { text: string; html: string; missing: string[]; error?: string }

function dateError(s: Source): string | undefined {
  const y = s.year?.trim(), m = s.month?.trim(), d = s.day?.trim();
  if (y && (!/^\d{1,4}$/.test(y) || Number(y) < 1)) return "Enter a year from 1 to 9999 or leave it blank.";
  if (s.type !== "website") return;
  if (m && (!/^\d{1,2}$/.test(m) || +m < 1 || +m > 12)) return "Enter a month from 1 to 12.";
  if (d && !m) return "Include a month when entering a day.";
  if ((d || m) && !y) return "Include a publication year with the month or day.";
  if (d && m && y) {
    const leap = +y % 4 === 0 && (+y % 100 !== 0 || +y % 400 === 0);
    const last = [31,leap ? 29 : 28,31,30,31,30,31,31,30,31,30,31][+m-1]!;
    if (!/^\d{1,2}$/.test(d) || +d < 1 || +d > last) return `Enter a day from 1 to ${last} for that month.`;
  }
}

/**
 * An edition as APA and MLA write it: "2nd ed.", "Rev. ed.". Both styles leave the first edition
 * out, so "1", "1st" and "first" give null (QA audit). A bare number gets its ordinal.
 */
export function editionText(e: string | undefined): string | null {
  const v = (e ?? "").trim().replace(/(^|\s)(ed\.?|edition)$/i, "").trim();
  if (!v || /^(1|1st|first)$/i.test(v)) return null;
  if (/^\d+$/.test(v)) {
    const n = Number(v), t = n % 100;
    const suf = t >= 11 && t <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
    return `${n}${suf} ed.`;
  }
  return /^revised$/i.test(v) ? "Rev. ed." : `${v} ed.`;
}

/** Formats a reference in APA 7th or MLA 9th edition. `html` uses <i> for italics; `missing` lists recommended fields left empty. */
export function cite(s: Source, style: Style): Formatted {
  const error = dateError(s);
  if (error) return { text:"", html:"", missing:[], error };
  const missing: string[] = [];
  if (!s.title.trim()) missing.push("title");
  if (!s.authors.some((a) => a.family.trim())) missing.push("author");
  if (s.type === "article" && !s.journal?.trim()) missing.push("journal");
  if (s.type === "book" && !s.publisher?.trim()) missing.push("publisher");
  if (s.type === "website" && !s.url?.trim()) missing.push("URL");
  if (s.type !== "website" && !s.year?.trim()) missing.push("year");
  const parts: { t: string; i?: boolean }[] = [];
  const push = (t: string, i = false) => t && parts.push({ t, i });
  const title = s.title.trim();
  if (style === "apa") {
    const who = apaAuthors(s.authors);
    const m = Number(s.month);
    const date = s.year?.trim() ? `(${s.year.trim()}${s.type === "website" && m ? `, ${MONTHS[m - 1]}${s.day ? ` ${Number(s.day)}` : ""}` : ""}).` : "(n.d.).";
    const t = sentenceCase(title);
    if (who) { push(`${end(who)} `); push(`${date} `); }
    if (s.type === "article") {
      push(who ? `${end(t)} ` : `${end(t)} ${date} `);
      if (s.journal) { push(s.journal.trim(), true); }
      if (s.volume) { push(", "); push(s.volume.trim(), true); }
      if (s.issue) push(`(${s.issue.trim()})`);
      if (s.pages) push(`, ${s.pages.trim().replace(/-/g, "–")}`);
      push(". ");
      if (s.doi) push(doiUrl(s.doi.trim())); else if (s.url) push(s.url.trim());
    } else if (s.type === "book") {
      push(t, true);
      const ed = editionText(s.edition);
      if (ed) push(` (${ed})`);
      if (!who) push(` ${date}`);
      push(". ");
      if (s.publisher) push(`${end(s.publisher.trim())} `);
      if (s.doi) push(doiUrl(s.doi.trim())); else if (s.url) push(s.url.trim());
    } else {
      push(t, true);
      if (!who) push(` ${date}`);
      push(". ");
      if (s.publisher && s.publisher.trim() !== who) push(`${end(s.publisher.trim())} `);
      if (s.url) push(s.url.trim());
    }
  } else {
    const who = mlaAuthors(s.authors);
    if (who) push(`${end(who)} `);
    const t = titleCase(title);
    if (s.type === "book") {
      push(t, true); push(". ");
      const ed = editionText(s.edition);
      if (ed) push(`${ed}, `);
      if (s.publisher) push(`${s.publisher.trim()}, `);
      if (s.year) push(`${s.year.trim()}.`);
    } else if (s.type === "article") {
      push(`“${end(t)}” `);
      if (s.journal) push(s.journal.trim(), true);
      const bits = [s.volume ? `vol. ${s.volume.trim()}` : "", s.issue ? `no. ${s.issue.trim()}` : "", s.year ? s.year.trim() : "", s.pages ? `pp. ${s.pages.trim().replace(/-/g, "–")}` : ""].filter(Boolean);
      if (bits.length) push(`, ${bits.join(", ")}`);
      push(".");
      if (s.doi) push(` ${doiUrl(s.doi.trim())}.`); else if (s.url) push(` ${s.url.trim().replace(/^https?:\/\//, "")}.`);
    } else {
      push(`“${end(t)}” `);
      if (s.publisher) { push(s.publisher.trim(), true); push(", "); }
      const m = Number(s.month);
      const date = [s.day ? String(Number(s.day)) : "", m ? MLA_MONTHS[m - 1] : "", s.year?.trim() ?? ""].filter(Boolean).join(" ");
      if (date) push(`${date}, `);
      if (s.url) push(`${s.url.trim().replace(/^https?:\/\//, "")}.`);
      if (s.accessed) push(` Accessed ${s.accessed.trim()}.`);
    }
  }
  const text = parts.map((p) => p.t).join("").replace(/\s+/g, " ").replace(/ \./g, ".").trim();
  const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = parts.map((p) => (p.i ? `<i>${esc(p.t)}</i>` : esc(p.t))).join("").replace(/\s+/g, " ").replace(/ \./g, ".").trim();
  return { text, html, missing };
}
