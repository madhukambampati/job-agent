import { describe, expect, it } from "vitest";
import { filterResources, jobBankSearchUrl, RESOURCES } from "../src/directory";
import { dailyHours, exceedsDay, inBreak, parseHours, progress, scamAdvice, shiftsToCsv, SIGNS, TASKS, visibleTasks, weeklySummary, weekStart, type Shift } from "../src/engine";
import { tools } from "../src/index";

const shift = (id: string, date: string, hours: string, extra: Partial<Shift> = {}): Shift => ({ id, date, hours, employer: "", ...extra });

describe("directory", () => {
  it("lists only official https sources with a check date", () => {
    for (const r of RESOURCES) {
      expect(r.url).toMatch(/^https:\/\//);
      expect(r.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(["government", "non-profit"]).toContain(r.operator);
    }
    expect(new Set(RESOURCES.map((r) => r.id)).size).toBe(RESOURCES.length);
  });
  it("filters by province (national pages always shown), topic and text", () => {
    const on = filterResources(RESOURCES, "ON", "housing");
    expect(on.map((r) => r.id).sort()).toEqual(["cmhc-renting", "on-ltb"]);
    expect(filterResources(RESOURCES, "all", "all", "anti-fraud").map((r) => r.id)).toEqual(["cafc"]);
  });
  it("builds a Job Bank link with only the keyword", () => {
    expect(jobBankSearchUrl("  part time   cashier ")).toBe("https://www.jobbank.gc.ca/jobsearch/jobsearch?searchstring=part%20time%20cashier");
    expect(jobBankSearchUrl("")).toBe("https://www.jobbank.gc.ca/jobsearch/jobsearch");
  });
  it("every checklist source exists", () => {
    for (const t of TASKS) if (t.source) expect(RESOURCES.some((r) => r.id === t.source)).toBe(true);
  });
});

describe("work hours", () => {
  it("counts all employers toward the daily maximum, even for excluded work", () => {
    const totals = dailyHours([
      shift("a", "2026-12-07", "12,5"), shift("b", "2026-12-07", "12.5", { outsideCanada: true }),
      shift("c", "2026-12-08", "24"), shift("d", "2026-12-08", "invalid"),
    ]);
    expect(totals.get("2026-12-07")).toBe(25);
    expect(exceedsDay(totals.get("2026-12-07")!)).toBe(true);
    expect(exceedsDay(totals.get("2026-12-08")!)).toBe(false);
    expect(exceedsDay(24.000000000000004)).toBe(false);
  });
  it("parses hours and week starts", () => {
    expect([parseHours("4,5"), parseHours("25"), parseHours(""), parseHours("-1")]).toEqual([4.5, null, null, null]);
    expect(weekStart("2026-12-05", 1)).toBe("2026-11-30"); // Saturday → Monday
    expect(weekStart("2026-12-05", 0)).toBe("2026-11-29");
    expect(weekStart("2026-02-30")).toBeNull();
  });
  it("totals a week and flags near and over", () => {
    const { weeks } = weeklySummary([shift("a", "2026-11-30", "8"), shift("b", "2026-12-01", "8"), shift("c", "2026-12-02", "6")], [], 24);
    expect(weeks[0]).toMatchObject({ start: "2026-11-30", end: "2026-12-06", counted: 22, remaining: 2, status: "near" });
    const over = weeklySummary([shift("a", "2026-11-30", "13"), shift("b", "2026-12-01", "12")], [], 24).weeks[0];
    expect(over).toMatchObject({ counted: 25, remaining: 0, status: "over" });
  });
  it("leaves break days and employers outside Canada out of the count", () => {
    const breaks = [{ id: "w", label: "Winter", start: "2026-12-19", end: "2027-01-04" }];
    expect(inBreak("2026-12-25", breaks)).toBe(true);
    const { weeks } = weeklySummary([
      shift("a", "2026-12-21", "20"), shift("a2", "2026-12-22", "20"), // a full break week
      shift("b", "2026-12-15", "10"), shift("c", "2026-12-19", "12"), shift("c2", "2026-12-20", "18"), // partly break
      shift("d", "2026-12-08", "20", { outsideCanada: true }), shift("e", "2026-12-09", "5"),
    ], breaks, 24);
    const byStart = Object.fromEntries(weeks.map((w) => [w.start, w]));
    expect(byStart["2026-12-21"]).toMatchObject({ counted: 0, onBreak: 40, status: "break" });
    expect(byStart["2026-12-14"]).toMatchObject({ counted: 10, onBreak: 30, status: "partly-break" });
    expect(byStart["2026-12-07"]).toMatchObject({ counted: 5, excluded: 20, status: "within" });
    expect(weeks.map((w) => w.start)).toEqual(["2026-12-21", "2026-12-14", "2026-12-07"]);
  });
  it("reports unreadable shifts", () => {
    expect(weeklySummary([shift("x", "nope", "4"), shift("y", "2026-12-01", "abc")], [], 24).invalid).toEqual(["x", "y"]);
  });
  it("exports CSV sorted by date and guards formulas", () => {
    expect(shiftsToCsv([shift("b", "2026-12-02", "4", { employer: "=HYPERLINK()" }), shift("a", "2026-12-01", "3")]))
      .toBe('Date,Hours,Employer,Employer outside Canada\n"2026-12-01","3","","no"\n"2026-12-02","4","\'=HYPERLINK()","no"');
  });
});

describe("checklist and scams", () => {
  it("hides student-only steps for non-students and counts progress", () => {
    expect(visibleTasks(false).some((t) => t.studentsOnly)).toBe(false);
    const all = visibleTasks(true);
    const p = progress({ sin: true, bank: true, gone: true }, all);
    expect([p.done, p.total, p.byStage["first-week"].done]).toEqual([2, all.length, 2]);
  });
  it("scam advice escalates with the signs ticked for that kind only", () => {
    expect(scamAdvice("rental", []).level).toBe("none");
    expect(scamAdvice("rental", ["r-unseen", "j-fee"])).toEqual({ count: 1, level: "caution" });
    expect(scamAdvice("job", ["j-fee", "j-cheque"]).level).toBe("stop");
    expect(new Set(SIGNS.map((s) => s.id)).size).toBe(SIGNS.length);
  });
  it("registry entries are well formed", () => {
    expect(tools.map((t) => t.route)).toEqual(["/newcomer-canada", "/newcomer-uk", "/newcomer-australia", "/settlement-planner", "/work-hours-tracker", "/scam-awareness"]);
  });
});
