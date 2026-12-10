/** The calculator, date, unit, text, money and study tools whose engines run without a browser. */
import * as Calc from "@platform/everyday-tools/engine/calculator";
import * as Dates from "@platform/everyday-tools/engine/dates";
import * as Md from "@platform/everyday-tools/engine/markdown";
import * as Pw from "@platform/everyday-tools/engine/password";
import * as Text from "@platform/everyday-tools/engine/text";
import * as Units from "@platform/everyday-tools/engine/units";
import * as F from "@platform/finance-tools/engine";
import * as S from "@platform/student-tools/engine";
import { bool, num, readFile, str, writeFile } from "./files";
import { ok, ToolError, type Args, type JsonSchema, type Tool } from "./types";

type Props = JsonSchema["properties"];

function make(name: string, group: string, title: string, description: string, props: Props, required: string[], run: (a: Args) => string, readOnly = true): Tool {
  const inputSchema: JsonSchema = { type: "object", properties: props, required, additionalProperties: false };
  return {
    name, title, description, group, inputSchema, readOnly,
    call: async (a) => {
      const unknown = Object.keys(a).filter((k) => !(k in props));
      if (unknown.length) throw new ToolError(`Unknown argument${unknown.length > 1 ? "s" : ""}: ${unknown.join(", ")}. Accepted: ${Object.keys(props).join(", ")}.`);
      try { return ok(run(a)); } catch (e) { if (e instanceof ToolError) throw e; throw new ToolError((e as Error).message); }
    },
  };
}

const n2 = (x: number) => x.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf = (x: number, d = 4) => x.toLocaleString("en", { maximumFractionDigits: d });
const NUM = (description: string, extra: Record<string, unknown> = {}) => ({ type: "number", description, ...extra });

function ymd(a: Args, key: string, def?: Dates.Ymd): Dates.Ymd {
  const s = typeof a[key] === "string" ? (a[key] as string).trim() : "";
  if (!s) { if (def) return def; throw new ToolError(`"${key}" is required (YYYY-MM-DD).`); }
  const d = Dates.parseYmd(s);
  if (!d) throw new ToolError(`"${key}" must be a real date written YYYY-MM-DD.`);
  return d;
}
const showDate = (d: Dates.Ymd) => `${Dates.fmtYmd(d)} (${Dates.weekday(d)})`;

function textIn(a: Args, key = "input", fileKey = "input_file"): string {
  if (typeof a[fileKey] === "string" && a[fileKey]) return new TextDecoder().decode(readFile(a[fileKey] as string));
  return typeof a[key] === "string" ? (a[key] as string) : "";
}
const TEXT = { input: { type: "string", description: "The text." }, input_file: { type: "string", description: "Instead of input: a UTF-8 text file." } };

function list<T>(a: Args, key: string, item: (x: Record<string, unknown>, i: number) => T): T[] {
  const v = a[key];
  if (!Array.isArray(v) || !v.length) throw new ToolError(`"${key}" must be a non-empty list.`);
  return v.map((x, i) => { if (!x || typeof x !== "object") throw new ToolError(`"${key}" item ${i + 1} must be an object.`); return item(x as Record<string, unknown>, i); });
}

export function extraTools(): Tool[] {
  const unitIds = Units.QUANTITIES.flatMap((q) => q.units.map((u) => `${u.id} (${q.id})`));
  return [
    make("calculator", "everyday", "Scientific calculator", `Evaluate a maths expression exactly as typed: + - * / ^ %, brackets, functions (${Object.keys(Calc.FUNCTIONS).join(", ")}) and constants (pi, e, tau, phi). Safe: a real parser, not eval.`,
      { expression: { type: "string", description: 'e.g. "2^10 + sqrt(16) * sin(30)".' }, angle: { type: "string", enum: ["deg", "rad"], default: "deg" } }, ["expression"], (a) => {
        const x = Calc.evaluate(str(a, "expression"), { angle: a.angle === "rad" ? "rad" : "deg" });
        return Calc.formatResult(x);
      }),

    make("date-calculator", "everyday", "Date calculator", "Time between two dates (years, months, days, weeks, weekdays), or a date plus or minus days or months. Dates are YYYY-MM-DD; today is this computer's date.",
      { from: { type: "string", description: "Start date, YYYY-MM-DD (default today)." }, to: { type: "string", description: "End date, for a difference." }, add_days: { type: "integer" }, add_months: { type: "integer" } }, [], (a) => {
        const from = ymd(a, "from", Dates.todayYmd());
        if (a.to) {
          const to = ymd(a, "to");
          const b = Dates.between(from, to);
          return [`From ${showDate(from)} to ${showDate(to)}:`, `${b.years} years, ${b.months} months, ${b.days} days`, `Total: ${b.totalDays.toLocaleString("en")} days · ${nf(b.totalWeeks, 2)} weeks · ${b.totalMonths} whole months`, `Weekdays (Mon–Fri, both ends counted): ${Dates.weekdaysBetween(from, to)}`].join("\n");
        }
        if (a.add_days === undefined && a.add_months === undefined) throw new ToolError('Give "to" for a difference, or "add_days" / "add_months".');
        let d = from;
        if (a.add_months !== undefined) d = Dates.addMonths(d, num(a, "add_months", 0, -120000, 120000));
        if (a.add_days !== undefined) d = Dates.addDays(d, num(a, "add_days", 0, -3650000, 3650000));
        return `${showDate(from)} → ${showDate(d)}`;
      }),

    make("age-calculator", "everyday", "Age calculator", "Exact age from a date of birth, and the next birthday.",
      { birth: { type: "string", description: "Date of birth, YYYY-MM-DD." }, on: { type: "string", description: "Age on this date (default today)." } }, ["birth"], (a) => {
        const birth = ymd(a, "birth"), on = ymd(a, "on", Dates.todayYmd());
        if (Dates.toDays(on) < Dates.toDays(birth)) throw new ToolError("The date of birth is after the date asked about.");
        const b = Dates.between(birth, on), nb = Dates.nextBirthday(birth, on);
        return `${b.years} years, ${b.months} months, ${b.days} days (${b.totalDays.toLocaleString("en")} days)\nNext birthday: ${showDate(nb.date)}, in ${nb.days} day${nb.days === 1 ? "" : "s"}, turning ${nb.turning}`;
      }),

    make("unit-converter", "everyday", "Unit converter", `Convert length, weight, temperature, volume, area, speed, digital storage and time. Units: ${unitIds.join(", ")}.`,
      { value: NUM("The amount."), from: { type: "string", description: "Unit id, e.g. km." }, to: { type: "string", description: "Unit id, e.g. mi. Leave out to convert to every unit of that kind." } }, ["value", "from"], (a) => {
        const v = num(a, "value", 0), from = str(a, "from").toLowerCase();
        const q = Units.QUANTITIES.find((x) => x.units.some((u) => u.id === from));
        if (!q) throw new ToolError(`Unknown unit "${from}".`);
        const fu = q.units.find((u) => u.id === from)!;
        const to = typeof a.to === "string" && a.to ? a.to.toLowerCase() : "";
        if (to) {
          const tu = q.units.find((u) => u.id === to);
          if (!tu) throw new ToolError(`"${to}" isn't a ${q.name.toLowerCase()} unit. Units: ${q.units.map((u) => u.id).join(", ")}.`);
          return `${Units.display(v)} ${fu.name} = ${Units.display(Units.convert(q, from, to, v))} ${tu.name}`;
        }
        return q.units.filter((u) => u.id !== from).map((u) => `${Units.display(Units.convert(q, from, u.id, v))} ${u.name} (${u.id})`).join("\n");
      }),

    make("percentage-calculator", "everyday", "Percentage calculator", 'Percent questions: "of" (P% of X), "what" (X is what % of Y), "change" (% change from X to Y), "apply" (X plus P%), "reverse" (the original before a P% change gave X).',
      { mode: { type: "string", enum: ["of", "what", "change", "apply", "reverse"] }, x: NUM("X"), y: NUM("Y (for what and change)"), p: NUM("P, the percentage (for of, apply and reverse)") }, ["mode", "x"], (a) => {
        const x = num(a, "x", 0), y = () => { if (a.y === undefined) throw new ToolError('"y" is required here.'); return num(a, "y", 0); }, p = () => { if (a.p === undefined) throw new ToolError('"p" is required here.'); return num(a, "p", 0); };
        switch (a.mode) {
          case "of": return `${nf(p())}% of ${nf(x)} = ${nf((p() / 100) * x, 6)}`;
          case "what": { const r = (y() === 0 ? null : (x / y()) * 100); return r === null ? "Can't divide by zero." : `${nf(x)} is ${nf(r, 6)}% of ${nf(y())}`; }
          case "change": { const r = x === 0 ? null : ((y() - x) / Math.abs(x)) * 100; return r === null ? "A change from zero has no percentage." : `${nf(x)} → ${nf(y())}: ${r >= 0 ? "+" : ""}${nf(r, 6)}% (${nf(y() - x)} difference)`; }
          case "apply": return `${nf(x)} ${p() >= 0 ? "+" : "−"} ${nf(Math.abs(p()))}% = ${nf(x * (1 + p() / 100), 6)}`;
          case "reverse": return p() === -100 ? "A −100% change leaves nothing to work back from." : `Before a ${nf(p())}% change: ${nf(x / (1 + p() / 100), 6)}`;
          default: throw new ToolError('"mode" must be of, what, change, apply or reverse.');
        }
      }),

    make("password-generator", "security", "Password generator", "Random passwords from this computer's secure random generator, with at least one character of each kind chosen.",
      { length: { type: "integer", default: 20, minimum: 4, maximum: 256 }, count: { type: "integer", default: 1, minimum: 1, maximum: 100 }, lower: { type: "boolean", default: true }, upper: { type: "boolean", default: true }, digits: { type: "boolean", default: true }, symbols: { type: "boolean", default: true }, avoid_ambiguous: { type: "boolean", default: false, description: "Leave out look-alikes such as l, 1, O and 0." } }, [], (a) => {
        const sets = (["lower", "upper", "digits", "symbols"] as Pw.SetName[]).filter((s) => bool(a, s, true));
        const o = { length: num(a, "length", 20, 4, 256), sets, avoidAmbiguous: bool(a, "avoid_ambiguous", false) };
        const out = Array.from({ length: num(a, "count", 1, 1, 100) }, () => Pw.generate(o));
        const bits = Pw.entropyBits(o.length, Pw.alphabetSize(o));
        return `${out.join("\n")}\n\nStrength: ${Pw.strengthLabel(bits)} (about ${Math.round(bits)} bits)`;
      }, false),

    make("word-counter", "text", "Word counter", "Characters (as people count them, emoji once), words in any script, sentences, paragraphs, lines, reading and speaking time, and the most used words.",
      TEXT, [], (a) => {
        const t = textIn(a);
        const s = Text.stats(t);
        const top = Text.topWords(t, 10);
        return [`Words: ${s.words}`, `Characters: ${s.characters} (${s.charactersNoSpaces} without spaces)`, `Sentences: ${s.sentences} · Paragraphs: ${s.paragraphs} · Lines: ${s.lines}`, `Reading time: about ${s.readingMinutes} min · Speaking: about ${s.speakingMinutes} min`, top.length ? `Most used: ${top.map(([w, n]) => `${w} (${n})`).join(", ")}` : ""].filter(Boolean).join("\n");
      }),

    make("text-compare", "text", "Compare two texts", "Line-by-line differences between two texts, as a unified diff (- removed, + added).",
      { a: { type: "string", description: "The original text." }, b: { type: "string", description: "The changed text." }, a_file: { type: "string" }, b_file: { type: "string" }, ignore_case: { type: "boolean", default: false }, ignore_space: { type: "boolean", default: false } }, [], (a) => {
        const ops = Text.diffLines(textIn(a, "a", "a_file"), textIn(a, "b", "b_file"), { ignoreCase: bool(a, "ignore_case", false), ignoreSpace: bool(a, "ignore_space", false) });
        const add = ops.filter((o) => o.op === "add").length, del = ops.filter((o) => o.op === "del").length;
        if (!add && !del) return "The texts are the same.";
        return `${del} line${del === 1 ? "" : "s"} removed, ${add} added\n\n${ops.map((o) => `${o.op === "add" ? "+" : o.op === "del" ? "-" : " "} ${o.text}`).join("\n")}`;
      }),

    make("text-cleaner", "text", "Text cleaner", "Tidy lines: trim, collapse spaces, remove blank or duplicate lines, sort, or join into one line.",
      { ...TEXT, trim_lines: { type: "boolean", default: true }, collapse_spaces: { type: "boolean", default: true }, remove_blank_lines: { type: "boolean", default: false }, remove_duplicates: { type: "boolean", default: false }, duplicates_ignore_case: { type: "boolean", default: false }, sort: { type: "string", enum: ["none", "asc", "desc", "length", "reverse", "natural"], default: "none" }, remove_line_breaks: { type: "boolean", default: false } }, [], (a) => {
        const r = Text.clean(textIn(a), { trimLines: bool(a, "trim_lines", true), collapseSpaces: bool(a, "collapse_spaces", true), removeBlankLines: bool(a, "remove_blank_lines", false), removeDuplicates: bool(a, "remove_duplicates", false), duplicatesIgnoreCase: bool(a, "duplicates_ignore_case", false), sort: (a.sort ?? "none") as Text.CleanOptions["sort"], removeLineBreaks: bool(a, "remove_line_breaks", false) });
        return r.removed ? `${r.text}\n\nNote: ${r.removed} duplicate line${r.removed === 1 ? "" : "s"} removed.` : r.text;
      }),

    make("markdown-to-html", "developer", "Markdown to HTML", "Render Markdown (CommonMark and GitHub tables, task lists, strikethrough, footnotes) to safe HTML: raw HTML and javascript: links in the source are escaped. Optionally a complete web page.",
      { ...TEXT, standalone: { type: "boolean", default: false, description: "A complete HTML page with simple styling." }, title: { type: "string", description: "Page title (standalone only; default the first heading)." }, output_file: { type: "string", description: "Optional: save the HTML to this path." }, overwrite: { type: "boolean", default: false } }, [], (a) => {
        const src = textIn(a);
        const html = bool(a, "standalone", false) ? Md.standaloneHtml(typeof a.title === "string" && a.title ? a.title : Md.firstHeading(src) ?? "Document", src) : Md.renderMarkdown(src);
        if (typeof a.output_file === "string" && a.output_file) return `Saved ${writeFile(a.output_file, html, { overwrite: a.overwrite === true, inputs: typeof a.input_file === "string" ? [a.input_file] : [] })}`;
        return html;
      }),

    make("loan-emi-calculator", "finance", "Loan EMI calculator", "Monthly instalment (EMI) for a loan, total interest, and the payment schedule, optionally with an extra payment each month.",
      { principal: NUM("Loan amount.", { minimum: 0 }), annual_rate: NUM("Interest rate per year, %.", { minimum: 0, maximum: 100 }), months: { type: "integer", minimum: 1, maximum: 1200 }, extra: NUM("Extra paid every month.", { default: 0, minimum: 0 }), schedule: { type: "string", enum: ["none", "yearly", "monthly"], default: "yearly" } }, ["principal", "annual_rate", "months"], (a) => {
        const p = num(a, "principal", 0, 0), r = num(a, "annual_rate", 0, 0, 100), m = num(a, "months", 12, 1, 1200), extra = num(a, "extra", 0, 0);
        const emi = F.emi(p, r, m), s = F.amortize(p, r, m, extra);
        const lines = [`EMI: ${n2(emi)} per month${extra ? ` (+ ${n2(extra)} extra)` : ""}`, `Paid off in ${s.rows.length} months`, `Total interest: ${n2(s.totalInterest)}`, `Total paid: ${n2(s.totalPaid)}`];
        const mode = a.schedule ?? "yearly";
        if (mode !== "none") {
          const rows = mode === "monthly" ? s.rows : s.rows.filter((x, i) => x.month % 12 === 0 || i === s.rows.length - 1);
          lines.push("", "| Month | Payment | Interest | Principal | Balance |", "| --- | --- | --- | --- | --- |", ...rows.map((x) => `| ${x.month} | ${n2(x.payment)} | ${n2(x.interest)} | ${n2(x.principal)} | ${n2(x.balance)} |`));
        }
        return lines.join("\n");
      }),

    make("compound-interest-calculator", "finance", "Compound interest calculator", "Growth of savings with compound interest and optional monthly deposits, year by year.",
      { principal: NUM("Starting amount.", { minimum: 0 }), annual_rate: NUM("Interest rate per year, %.", { minimum: -100, maximum: 100 }), years: { type: "integer", minimum: 1, maximum: 100 }, compounding_per_year: { type: "integer", enum: [1, 2, 4, 12, 365], default: 12 }, monthly_deposit: NUM("Added every month.", { default: 0, minimum: 0 }) }, ["principal", "annual_rate", "years"], (a) => {
        const r = F.compound({ principal: num(a, "principal", 0, 0), annualRatePct: num(a, "annual_rate", 0, -100, 100), years: num(a, "years", 1, 1, 100), perYear: num(a, "compounding_per_year", 12), monthly: num(a, "monthly_deposit", 0, 0) });
        return [`Final balance: ${F.money(r.exact.balance)}`, `Deposits: ${F.money(r.exact.deposits)} · Interest earned: ${F.money(r.exact.interest)}`, "", "| Year | Deposits | Interest | Balance |", "| --- | --- | --- | --- |", ...r.rows.map((x) => `| ${x.year} | ${F.money(x.exact.deposits)} | ${F.money(x.exact.interest)} | ${F.money(x.exact.balance)} |`)].join("\n");
      }),

    make("simple-interest-calculator", "finance", "Simple interest calculator", "Interest that doesn't compound: principal × rate × time.",
      { principal: NUM("Amount.", { minimum: 0 }), annual_rate: NUM("Rate per year, %."), years: NUM("Time in years.", { minimum: 0 }) }, ["principal", "annual_rate", "years"], (a) => {
        const r = F.simpleInterest(num(a, "principal", 0, 0), num(a, "annual_rate", 0), num(a, "years", 0, 0));
        return `Interest: ${n2(r.interest)}\nTotal: ${n2(r.total)}`;
      }),

    make("savings-goal-calculator", "finance", "Savings goal calculator", "How much to save each month to reach a target by a date, or how long a monthly amount takes.",
      { target: NUM("The goal.", { minimum: 0 }), current: NUM("Saved already.", { default: 0, minimum: 0 }), annual_rate: NUM("Interest per year, %.", { default: 0 }), months: { type: "integer", minimum: 1, maximum: 1200, description: "Months to reach it (to get the monthly amount)." }, monthly: NUM("Monthly saving (to get the time).", { minimum: 0 }) }, ["target"], (a) => {
        const t = num(a, "target", 0, 0), c = num(a, "current", 0, 0), r = num(a, "annual_rate", 0);
        if (a.months !== undefined) return `Save ${n2(F.savingsDeposit(t, c, r, num(a, "months", 12, 1, 1200)))} per month.`;
        if (a.monthly !== undefined) { const m = F.monthsToGoal(t, c, r, num(a, "monthly", 0, 0)); return m === null ? "At that rate the goal isn't reached within 100 years." : `${m} months (${Math.floor(m / 12)} years ${m % 12} months).`; }
        throw new ToolError('Give "months" (to get the monthly amount) or "monthly" (to get the time).');
      }),

    make("split-bill-calculator", "finance", "Split a bill", "Split a total plus tip between people, evenly or by shares, so the parts add up to the cent.",
      { total: NUM("Bill total.", { minimum: 0 }), tip_percent: NUM("Tip, %.", { default: 0, minimum: 0, maximum: 100 }), people: { type: "integer", minimum: 1, maximum: 1000 }, weights: { type: "array", items: { type: "number", minimum: 0 }, description: "Optional shares per person, e.g. [2, 1, 1]." } }, ["total", "people"], (a) => {
        const w = Array.isArray(a.weights) ? (a.weights as unknown[]).map(Number) : undefined;
        const people = num(a, "people", 1, 1, 1000);
        if (w && w.length !== people) throw new ToolError('"weights" needs one number per person.');
        const r = F.splitBill(num(a, "total", 0, 0), num(a, "tip_percent", 0, 0, 100), people, w);
        return `Total with tip: ${n2(r.grand)}\n${r.shares.map((s, i) => `Person ${i + 1}: ${n2(s)}`).join("\n")}`;
      }),

    make("salary-converter", "finance", "Pay period converter", "Convert pay between hourly, daily, weekly, monthly and yearly.",
      { amount: NUM("Pay.", { minimum: 0 }), per: { type: "string", enum: F.PERIODS }, hours_per_week: NUM("", { default: 40, minimum: 1, maximum: 168 }), days_per_week: NUM("", { default: 5, minimum: 1, maximum: 7 }), weeks_per_year: NUM("Paid weeks per year.", { default: 52, minimum: 1, maximum: 53 }) }, ["amount", "per"], (a) => {
        if (!F.PERIODS.includes(a.per as F.Period)) throw new ToolError(`"per" must be one of ${F.PERIODS.join(", ")}.`);
        const r = F.convertPay(num(a, "amount", 0, 0), a.per as F.Period, { hoursPerWeek: num(a, "hours_per_week", 40, 1, 168), daysPerWeek: num(a, "days_per_week", 5, 1, 7), weeksPerYear: num(a, "weeks_per_year", 52, 1, 53) });
        return F.PERIODS.map((k) => `Per ${k}: ${n2(r[k])}`).join("\n");
      }),

    make("overtime-calculator", "finance", "Overtime pay calculator", "Pay for hours worked with overtime above a weekly threshold at a multiplier (e.g. time and a half).",
      { hours: NUM("Hours worked.", { minimum: 0 }), rate: NUM("Hourly rate.", { minimum: 0 }), threshold: NUM("Overtime starts after this many hours.", { default: 40, minimum: 0 }), multiplier: NUM("Overtime multiplier.", { default: 1.5, minimum: 1, maximum: 5 }) }, ["hours", "rate"], (a) => {
        const r = F.overtimePay(num(a, "hours", 0, 0), num(a, "rate", 0, 0), num(a, "threshold", 40, 0), num(a, "multiplier", 1.5, 1, 5));
        return `Regular: ${nf(r.regularHours)} h = ${n2(r.regularPay)}\nOvertime: ${nf(r.overtimeHours)} h = ${n2(r.overtimePay)}\nTotal: ${n2(r.total)}`;
      }),

    make("gpa-calculator", "student", "GPA calculator", `Grade point average from courses, credits and grades, on a 4-point letter scale, a 10-point scale, or your own scale.`,
      { courses: { type: "array", items: { type: "object", properties: { name: { type: "string" }, credits: { type: "number" }, grade: { type: "string" } }, required: ["credits", "grade"] } }, scale: { type: "string", enum: ["letter-4", "points-10"], default: "letter-4" }, custom_scale: { type: "object", additionalProperties: { type: "number" }, description: 'Your own scale instead, e.g. {"A": 4, "B": 3}.' } }, ["courses"], (a) => {
        const courses = list(a, "courses", (x) => ({ name: String(x.name ?? ""), credits: Number(x.credits), grade: String(x.grade ?? "") }));
        const scale = a.custom_scale && typeof a.custom_scale === "object" ? Object.entries(a.custom_scale as Record<string, number>).map(([grade, points]) => ({ grade, points: Number(points) })) : S.EXAMPLE_SCALES[(a.scale as string) ?? "letter-4"]?.rows;
        if (!scale?.length) throw new ToolError('"scale" must be letter-4 or points-10, or give custom_scale.');
        const r = S.gpa(courses, scale);
        return [`GPA: ${r.gpa === null ? "no gradable courses" : r.gpa.toFixed(2)}`, `Credits: ${nf(r.credits)} · Quality points: ${nf(r.qualityPoints)}`, r.skipped.length ? `Skipped (unknown grade or no credits): ${r.skipped.map((i) => courses[i]!.name || `course ${i + 1}`).join(", ")}` : "", "Check the scale against your institution's official one."].filter(Boolean).join("\n");
      }),

    make("attendance-calculator", "student", "Attendance calculator", "Attendance percentage, and how many classes you must attend in a row to reach the minimum, or how many you can miss.",
      { attended: { type: "integer", minimum: 0 }, held: { type: "integer", minimum: 0 }, minimum_percent: NUM("", { default: 75, minimum: 0, maximum: 100 }) }, ["attended", "held"], (a) => {
        const min = num(a, "minimum_percent", 75, 0, 100);
        const r = S.attendance(num(a, "attended", 0, 0), num(a, "held", 0, 0), min);
        return `Attendance: ${r.pct.toFixed(2)}%\n${r.pct < min ? (Number.isFinite(r.mustAttend) ? `Attend the next ${r.mustAttend} classes in a row to reach ${min}%.` : `${min}% can't be reached after missing a class.`) : Number.isFinite(r.canMiss) ? `You can miss ${r.canMiss} more class${r.canMiss === 1 ? "" : "es"} and stay at or above ${min}%.` : "No minimum set."}`;
      }),

    make("grade-calculator", "student", "Weighted grade calculator", "Course grade from weighted parts (assignments, exams), and the average needed on what's left to reach a target.",
      { components: { type: "array", items: { type: "object", properties: { name: { type: "string" }, weight: { type: "number" }, score: { type: ["number", "null"], description: "Percent, or null if not marked yet." } }, required: ["weight"] } }, target: NUM("Target final grade, %.", { minimum: 0, maximum: 100 }) }, ["components"], (a) => {
        const comps = list(a, "components", (x) => ({ name: String(x.name ?? ""), weight: Number(x.weight), score: x.score === null || x.score === undefined ? null : Number(x.score) }));
        const r = S.weightedGrade(comps, a.target === undefined ? undefined : num(a, "target", 0, 0, 100));
        return [`Current grade (marked parts): ${r.current === null ? "nothing marked yet" : r.current.toFixed(2) + "%"}`, `Secured so far: ${(r.secured).toFixed(2)}% of the final`, `Best possible: ${r.finalIfPerfect.toFixed(2)}%`, r.needed !== null ? `Needed on the rest for ${a.target}%: ${r.needed.toFixed(2)}%${r.needed > 100 ? " (not reachable)" : r.needed <= 0 ? " (already reached)" : ""}` : "", r.totalWeight !== 100 ? `Note: the weights add up to ${r.totalWeight}, not 100.` : ""].filter(Boolean).join("\n");
      }),

    make("citation-generator", "student", "Citation generator", "APA 7 or MLA 9 references for books, articles and websites. Check names and capitalisation of proper nouns.",
      { style: { type: "string", enum: ["apa", "mla"], default: "apa" }, type: { type: "string", enum: ["book", "article", "website"] }, authors: { type: "array", items: { type: "object", properties: { given: { type: "string" }, family: { type: "string" } }, required: ["family"] } }, title: { type: "string" }, year: { type: "string" }, month: { type: "string" }, day: { type: "string" }, publisher: { type: "string", description: "Book publisher or website name." }, edition: { type: "string" }, journal: { type: "string" }, volume: { type: "string" }, issue: { type: "string" }, pages: { type: "string" }, doi: { type: "string" }, url: { type: "string" }, accessed: { type: "string", description: "Date accessed (websites, MLA)." } }, ["type", "title"], (a) => {
        const src: S.Source = { type: a.type as S.SourceType, authors: Array.isArray(a.authors) ? (a.authors as S.Person[]).map((p) => ({ given: String(p.given ?? ""), family: String(p.family ?? "") })) : [], title: str(a, "title") };
        for (const k of ["year", "month", "day", "publisher", "edition", "journal", "volume", "issue", "pages", "doi", "url", "accessed"] as const) if (typeof a[k] === "string" && a[k]) src[k] = a[k] as string;
        const r = S.cite(src, a.style === "mla" ? "mla" : "apa");
        return r.missing.length ? `${r.text}\n\nMissing: ${r.missing.join(", ")}` : r.text;
      }),
  ];
}
