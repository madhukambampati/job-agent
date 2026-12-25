/** Forms that become a finished page: each paper lists its fields and writes HTML, or text the person can edit first. */
import { numberToWords } from "@platform/dev-tools/engine";

export type Values = Record<string, string>;
export interface PaperField { key: string; label: string; type?: "text" | "area" | "date" | "month" | "number" | "select" | "photo"; def?: string; example?: string; choices?: [string, string][]; optional?: boolean; wide?: boolean; hint?: string }
export interface Paper {
  id: string; name: string; fields: PaperField[]; file: string;
  /** Text to review and edit before the PDF is made. */
  text?: (v: Values) => string;
  html?: (v: Values) => string;
  css?: string; landscape?: boolean; margin?: number; size?: number;
}

export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const br = (s: string) => esc(s.trim()).replace(/\n/g, "<br>");
export const day = (iso: string, locale = "en-GB") => { const [y, m, d] = iso.split("-").map(Number); return y && m && d ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(new Date(y, m - 1, d)) : "____________"; };
const amount = (s: string) => { const n = Number(s); if (!(n > 0) || n > 1e11) throw new Error("Enter an amount above zero."); return n; };
/** "Rs." and not the sign: the standard PDF fonts lack it, so the amount would become a picture that can't be copied. */
export const rupees = (n: number) => `Rs. ${n.toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const inWords = (n: number) => { const whole = Math.floor(n), paise = Math.round((n - whole) * 100), w = numberToWords(whole, "indian"); return `Rupees ${w.toLowerCase()}${paise ? ` and ${numberToWords(paise, "indian").toLowerCase()} paise` : ""} only`; };

/** Every month from one "2026-04" to another, inclusive. */
export function monthsBetween(from: string, to: string): string[] {
  const read = (s: string) => { const m = /^(\d{4})-(\d{2})$/.exec(s); if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) throw new Error("Choose the first and the last month."); return Number(m[1]) * 12 + Number(m[2]) - 1; };
  const a = read(from), b = read(to);
  if (b < a) throw new Error("The last month must not be before the first one.");
  if (b - a > 35) throw new Error("Make up to 36 receipts at a time.");
  return Array.from({ length: b - a + 1 }, (_, i) => `${Math.floor((a + i) / 12)}-${String((a + i) % 12 + 1).padStart(2, "0")}`);
}
const lastDay = (month: string) => { const [y, m] = month.split("-").map(Number); return `${month}-${String(new Date(y!, m!, 0).getDate()).padStart(2, "0")}`; };
const monthName = (month: string) => { const [y, m] = month.split("-").map(Number); return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(new Date(y!, m! - 1, 1)); };

export const RENT_RECEIPT: Paper = {
  id: "rent-receipt-generator", name: "Rent Receipt", file: "rent-receipts", margin: 40, size: 10.5,
  fields: [
    { key: "tenant", label: "Tenant's name", example: "Asha Reddy" }, { key: "landlord", label: "Landlord's name", example: "Ravi Kumar" },
    { key: "address", label: "Address of the rented home", type: "area", wide: true, example: "Flat 302, Lake View, Hyderabad 500001" },
    { key: "rent", label: "Monthly rent (₹)", type: "number", example: "18000" },
    { key: "how", label: "Paid by", type: "select", def: "bank transfer", choices: [["bank transfer", "Bank transfer"], ["UPI", "UPI"], ["cash", "Cash"], ["cheque", "Cheque"]] },
    { key: "from", label: "First month", type: "month", example: "2026-04" }, { key: "to", label: "Last month", type: "month", example: "2026-06" },
    { key: "pan", label: "Landlord's PAN", optional: true }, { key: "place", label: "Place", optional: true, example: "Hyderabad" },
  ],
  css: "table{width:100%;border-collapse:collapse;margin-top:14pt} td.box{border:1px solid #555555;padding:12pt} h2{text-align:center;font-size:14pt;margin:0 0 6pt} p{margin:5pt 0} .r{text-align:right;margin-top:26pt} .new{page-break-before:always;margin:0;font-size:4pt}",
  html: v => {
    const rent = amount(v.rent!);
    return monthsBetween(v.from!, v.to!).map((m, i) => `${i && i % 3 === 0 ? '<p class="new">&nbsp;</p>' : ""}<table><tr><td class="box"><h2>RENT RECEIPT</h2><p>Receipt no. ${i + 1} · Date: ${day(lastDay(m))}</p>
<p>Received from <b>${esc(v.tenant!)}</b> the sum of <b>${rupees(rent)}</b> (${inWords(rent)}) by ${esc(v.how!)}, as rent for the month of <b>${monthName(m)}</b> for the home at ${br(v.address!).replace(/<br>/g, ", ")}.</p>
${v.pan ? `<p>Landlord's PAN: ${esc(v.pan.toUpperCase())}</p>` : ""}${v.place ? `<p>Place: ${esc(v.place)}</p>` : ""}<p class="r">Signature of landlord<br><b>${esc(v.landlord!)}</b></p></td></tr></table>`).join("");
  },
};

export const RENT_AGREEMENT: Paper = {
  id: "rental-agreement-generator", name: "Rental Agreement Draft", file: "rental-agreement-draft",
  fields: [
    { key: "landlord", label: "Landlord's name", example: "Ravi Kumar" }, { key: "tenant", label: "Tenant's name", example: "Asha Reddy" },
    { key: "laddress", label: "Landlord's address", type: "area", example: "12 Park Road, Hyderabad" }, { key: "taddress", label: "Tenant's permanent address", type: "area", example: "4 Temple Street, Vijayawada" },
    { key: "address", label: "Address of the rented home", type: "area", wide: true, example: "Flat 302, Lake View, Hyderabad 500001" },
    { key: "start", label: "Start date", type: "date", example: "2026-04-01" }, { key: "months", label: "Length (months)", type: "number", def: "11" },
    { key: "rent", label: "Monthly rent (₹)", type: "number", example: "18000" }, { key: "deposit", label: "Security deposit (₹)", type: "number", example: "36000" },
    { key: "due", label: "Rent is due by day", type: "number", def: "5" }, { key: "notice", label: "Notice period (months)", type: "number", def: "1" },
    { key: "raise", label: "Rent increase on renewal (%)", type: "number", def: "5" }, { key: "city", label: "City", example: "Hyderabad" },
  ],
  text: v => {
    const rent = amount(v.rent!), dep = amount(v.deposit!), n = (k: string, max: number) => { const x = Number(v[k]); if (!Number.isInteger(x) || x < 1 || x > max) throw new Error("Check the length, due day and notice period."); return x; };
    const months = n("months", 120), due = n("due", 28), notice = n("notice", 12), one = (s: string) => s.trim().replace(/\s*\n\s*/g, ", ");
    const [y, m, d] = v.start!.split("-").map(Number), end = new Date(y!, m! - 1 + months, d! - 1), iso = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`;
    return `RENTAL AGREEMENT (DRAFT)

This agreement is made at ${v.city} on ${day(v.start!)} between:

${v.landlord}, of ${one(v.laddress!)} (the "Landlord"), and
${v.tenant}, of ${one(v.taddress!)} (the "Tenant").

1. The home. The Landlord lets to the Tenant the home at ${one(v.address!)}, to live in only.

2. Period. The tenancy is for ${months} months, from ${day(v.start!)} to ${day(iso)}. It may be renewed if both agree in writing.

3. Rent. The rent is ${rupees(rent)} (${inWords(rent)}) a month, paid by day ${due} of each month. The Landlord gives a receipt for each payment.

4. Deposit. The Tenant pays a security deposit of ${rupees(dep)} (${inWords(dep)}). It carries no interest. The Landlord returns it when the Tenant leaves, less unpaid rent, unpaid bills and the cost of damage beyond normal wear.

5. Bills. The Tenant pays for electricity, water, gas and internet used in the home. The Landlord pays the property tax.

6. Care. The Tenant keeps the home clean and in good order, and does not make changes to the building without the Landlord's written consent. The Landlord carries out major repairs.

7. Use. The Tenant does not sublet the home, run a business that is against the law or the building's rules, or keep dangerous goods in it.

8. Visits. The Landlord may visit to inspect or repair the home at a reasonable time, after telling the Tenant at least 24 hours before, except in an emergency.

9. Ending early. Either side may end this agreement by giving ${notice} ${notice > 1 ? "months'" : "month's"} written notice.

10. Renewal. If the agreement is renewed, the rent goes up by ${Number(v.raise) || 0}%, unless both agree otherwise.

11. Leaving. At the end, the Tenant hands over the empty home, the keys, and the fittings listed by both sides.

Signed by both sides:


Landlord: ______________________
${v.landlord}


Tenant: ______________________
${v.tenant}


Witness 1, name and address: ______________________________


Witness 2, name and address: ______________________________
`;
  },
};

const who: PaperField[] = [{ key: "name", label: "Your name", example: "Asha Reddy" }, { key: "date", label: "Date", type: "date", example: "2026-04-10" }];
const letter = (to: string, subject: string, body: string, v: Values, extra = "") => `Date: ${day(v.date!)}

To
${to}

Subject: ${subject}

Respected Sir/Madam,

${body}

Thank you.

Yours faithfully,

${v.name}${extra}
`;
const span: PaperField[] = [{ key: "from", label: "From date", type: "date", example: "2026-04-13" }, { key: "to", label: "To date", type: "date", example: "2026-04-15" }];
const reason: PaperField = { key: "reason", label: "Reason", example: "a family function in my home town", wide: true };
const days = (v: Values) => { const n = Math.round((Date.parse(v.to!) - Date.parse(v.from!)) / 864e5) + 1; if (!(n >= 1)) throw new Error("The last date must not be before the first one."); return `${n} day${n > 1 ? "s" : ""}, from ${day(v.from!)} to ${day(v.to!)}`; };
const bank: PaperField[] = [{ key: "bank", label: "Bank and branch", example: "Example Bank, Lake Road Branch" }, { key: "account", label: "Account number", hint: "The last 4 digits are enough for a draft.", example: "XXXXXX1234" }, { key: "phone", label: "Phone number", optional: true }];
const contact = (v: Values) => v.phone ? `\nPhone: ${v.phone}` : "";

export const LETTERS: Paper[] = [
  { id: "leave-work", name: "Leave letter: work", file: "leave-letter", fields: [...who, { key: "boss", label: "Manager and company", example: "The Manager, Example Company" }, ...span, reason, { key: "cover", label: "Who covers your work", optional: true, example: "Ravi Kumar" }],
    text: v => letter(v.boss!, "Request for leave", `I request leave for ${days(v)}, because of ${v.reason}.${v.cover ? ` ${v.cover} will look after my work while I am away.` : ""} I will be back at work on the next working day. Please approve my leave.`, v) },
  { id: "leave-school", name: "Leave letter: school or college", file: "leave-letter", fields: [...who, { key: "school", label: "School or college", example: "The Principal, Example High School" }, { key: "student", label: "Student's name", example: "Kiran Reddy" }, { key: "class", label: "Class and section", example: "Class 8, Section B" }, ...span, reason],
    text: v => letter(v.school!, `Leave for ${v.student}, ${v.class}`, `${v.student} of ${v.class} cannot attend for ${days(v)}, because of ${v.reason}. Please grant leave for these days. We will make sure the missed lessons are completed.`, v) },
  { id: "bank-address", name: "Bank: change of address", file: "bank-letter", fields: [...who, ...bank, { key: "new", label: "New address", type: "area", wide: true, example: "Flat 302, Lake View, Hyderabad 500001" }],
    text: v => letter(`The Branch Manager\n${v.bank}`, "Change of address in my account", `I hold account number ${v.account} at your branch. I have moved. Please change my address in your records to:\n\n${v.new}\n\nI enclose a copy of my proof of address.`, v, contact(v)) },
  { id: "bank-close", name: "Bank: close an account", file: "bank-letter", fields: [...who, ...bank, { key: "where", label: "Where to send the balance", wide: true, example: "my account ending 9876 at Example Bank" }],
    text: v => letter(`The Branch Manager\n${v.bank}`, "Request to close my account", `I hold account number ${v.account} at your branch. Please close this account and send the remaining balance to ${v.where}. I return the unused cheques and the debit card with this letter. Please confirm in writing when the account is closed.`, v, contact(v)) },
  { id: "bank-statement", name: "Bank: account statement", file: "bank-letter", fields: [...who, ...bank, ...span, { key: "why", label: "What it is for", example: "a visa application" }],
    text: v => { days(v); return letter(`The Branch Manager\n${v.bank}`, "Request for an account statement", `I hold account number ${v.account} at your branch. Please give me a stamped statement from ${day(v.from!)} to ${day(v.to!)}. I need it for ${v.why}.`, v, contact(v)); } },
  { id: "rti", name: "RTI application (India)", file: "rti-application", fields: [...who, { key: "office", label: "Public office", type: "area", example: "Municipal Office, Example Town" }, { key: "address", label: "Your address", type: "area", example: "4 Temple Street, Example Town" }, { key: "ask", label: "What you want to know, one question per line", type: "area", wide: true, example: "The amount approved for repairing Temple Street in 2025-26\nA copy of the work order" }, { key: "fee", label: "How you pay the fee", example: "Indian Postal Order", def: "Indian Postal Order" }],
    text: v => `Date: ${day(v.date!)}

To
The Public Information Officer
${v.office}

Subject: Application under the Right to Information Act, 2005

Respected Sir/Madam,

I am a citizen of India. Please give me this information:

${v.ask!.split("\n").filter(l => l.trim()).map((l, i) => `${i + 1}. ${l.trim()}`).join("\n")}

I pay the application fee by ${v.fee}. If the information is held by another office, please transfer this application to it under section 6(3) and tell me.

Yours faithfully,

${v.name}
${v.address}
` },
  { id: "resign", name: "Resignation letter", file: "resignation-letter", fields: [...who, { key: "boss", label: "Manager and company", example: "The Manager, Example Company" }, { key: "job", label: "Your job title", example: "Accountant" }, { key: "last", label: "Last working day", type: "date", example: "2026-05-10" }],
    text: v => letter(v.boss!, `Resignation from the post of ${v.job}`, `I resign from my post as ${v.job}. My last working day will be ${day(v.last!)}, which completes my notice period. I will hand over my work before I leave. I am grateful for the chance to work here. Please send my relieving letter and final settlement.`, v) },
  { id: "bonafide", name: "Bonafide certificate request", file: "certificate-request", fields: [...who, { key: "school", label: "School or college", example: "The Principal, Example College" }, { key: "course", label: "Course, year and roll number", example: "B.Com, 2nd year, roll no. 21" }, { key: "why", label: "What it is for", example: "a scholarship application" }],
    text: v => letter(v.school!, "Request for a bonafide certificate", `I am studying in your college: ${v.course}. I need a bonafide certificate for ${v.why}. Please issue it to me.`, v) },
];

const BIO: Record<string, string[]> = {
  en: ["Biodata", "Personal details", "Education and work", "Family details", "Contact", "Name", "Date of birth", "Time and place of birth", "Height", "Religion and community", "Education", "Work", "Income", "Father", "Mother", "Brothers and sisters", "Phone", "Address"],
  te: ["బయోడేటా", "వ్యక్తిగత వివరాలు", "చదువు, ఉద్యోగం", "కుటుంబ వివరాలు", "సంప్రదించండి", "పేరు", "పుట్టిన తేదీ", "పుట్టిన సమయం, స్థలం", "ఎత్తు", "మతం, సామాజిక వర్గం", "విద్య", "ఉద్యోగం", "ఆదాయం", "తండ్రి", "తల్లి", "సోదరులు, సోదరీమణులు", "ఫోన్", "చిరునామా"],
  hi: ["बायोडाटा", "व्यक्तिगत जानकारी", "शिक्षा और काम", "परिवार की जानकारी", "संपर्क", "नाम", "जन्म तिथि", "जन्म का समय और स्थान", "कद", "धर्म और समुदाय", "शिक्षा", "काम", "आय", "पिता", "माता", "भाई-बहन", "फ़ोन", "पता"],
};
const BIO_KEYS = ["name", "dob", "birth", "height", "community", "education", "work", "income", "father", "mother", "siblings", "phone", "address"];
export const BIODATA: Paper = {
  id: "biodata-maker", name: "Marriage Biodata", file: "biodata", margin: 45, size: 12,
  fields: [
    { key: "lang", label: "Headings in", type: "select", def: "en", choices: [["en", "English"], ["te", "తెలుగు"], ["hi", "हिन्दी"]] },
    { key: "colour", label: "Colour", type: "select", def: "8A2F3B", choices: [["8A2F3B", "Maroon"], ["8A6A12", "Gold"], ["0B6B5B", "Green"], ["1F4E8C", "Blue"]] },
    { key: "photo", label: "Photo", type: "photo", optional: true, wide: true },
    { key: "top", label: "Line at the top", optional: true, wide: true, hint: "For example a prayer or a greeting" },
    { key: "name", label: "Name", example: "Asha Reddy" }, { key: "dob", label: "Date of birth", type: "date", optional: true, example: "2000-06-14" },
    { key: "birth", label: "Time and place of birth", optional: true, example: "6:20 am, Vijayawada" }, { key: "height", label: "Height", optional: true, example: "5 ft 4 in" },
    { key: "community", label: "Religion and community", optional: true }, { key: "education", label: "Education", optional: true, example: "B.Tech, Computer Science" },
    { key: "work", label: "Work", optional: true, example: "Software engineer, Hyderabad" }, { key: "income", label: "Income", optional: true },
    { key: "father", label: "Father", optional: true, example: "Mohan Reddy, teacher" }, { key: "mother", label: "Mother", optional: true, example: "Lakshmi Reddy, homemaker" },
    { key: "siblings", label: "Brothers and sisters", optional: true, wide: true, example: "One younger brother" },
    { key: "phone", label: "Phone number", optional: true, example: "00000 00000" }, { key: "address", label: "Address", type: "area", optional: true, wide: true, example: "4 Temple Street, Vijayawada" },
  ],
  html: v => {
    const w = BIO[v.lang!] ?? BIO.en!, c = `#${v.colour}`, locale = v.lang === "en" ? "en-GB" : `${v.lang}-IN`;
    const rows = (keys: string[]) => keys.filter(k => v[k]?.trim()).map(k => `<tr><td style="width:36%;padding:4pt;color:${c}"><b>${w[5 + BIO_KEYS.indexOf(k)]}</b></td><td style="padding:4pt">${k === "dob" ? esc(day(v.dob!, locale)) : br(v[k]!)}</td></tr>`).join("");
    const part = (title: string, keys: string[]) => { const r = rows(keys); return r ? `<h2 style="font-size:13pt;color:#FFFFFF;background-color:${c};padding:4pt;margin:12pt 0 4pt">${title}</h2><table style="width:100%">${r}</table>` : ""; };
    return `${v.top ? `<p style="text-align:center;margin:0 0 4pt;color:${c}">${br(v.top)}</p>` : ""}<h1 style="text-align:center;font-size:24pt;color:${c};margin:0 0 8pt">${w[0]}</h1>${v.photo ? '<p style="text-align:center;margin:0"><img src="photo" alt="" style="height:150pt;width:auto"></p>' : ""}`
      + part(w[1]!, BIO_KEYS.slice(0, 5)) + part(w[2]!, BIO_KEYS.slice(5, 8)) + part(w[3]!, BIO_KEYS.slice(8, 11)) + part(w[4]!, BIO_KEYS.slice(11));
  },
};

/** "1-40, 45, A1-A20" as separate roll numbers. */
export function rollNumbers(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(/[,\n]/).map(p => p.trim()).filter(Boolean)) {
    const m = /^(\D*)(\d{1,9})\s*(?:-|–|to)\s*(\D*)(\d{1,9})$/i.exec(part);
    if (!m) { out.push(part); continue; }
    const a = Number(m[2]), b = Number(m[4]);
    if (b < a || b - a > 5000 || (m[3] && m[3] !== m[1])) throw new Error(`Check this range: ${part}`);
    for (let n = a; n <= b; n++) out.push(m[1]! + String(n).padStart(m[2]!.length, "0"));
  }
  if (out.length > 5000) throw new Error("Use up to 5,000 roll numbers.");
  if (new Set(out).size < out.length) throw new Error("A roll number is written twice.");
  return out;
}
/** Takes the classes in turn, column by column, so neighbours in a row sit different papers when they can. */
export function seat(classes: { name: string; rolls: string[] }[], rows: number, cols: number): string[][][] {
  const left = classes.map(c => ({ name: c.name, rolls: [...c.rolls] })), rooms: string[][][] = [];
  while (left.some(c => c.rolls.length)) {
    const room = Array.from({ length: rows }, () => Array<string>(cols).fill(""));
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const beside = c ? room[r]![c - 1]!.split("\n")[0] : "", open = left.filter(x => x.rolls.length);
      const from = left[c % left.length]!;
      const pick = from.rolls.length && from.name !== beside ? from : open.filter(x => x.name !== beside).sort((a, b) => b.rolls.length - a.rolls.length)[0] ?? open[0];
      if (pick) room[r]![c] = `${pick.name}\n${pick.rolls.shift()}`;
    }
    rooms.push(room);
  }
  return rooms;
}
export const SEATING: Paper = {
  id: "exam-seating-plan", name: "Exam Seating Plan", file: "seating-plan", landscape: true, margin: 36,
  fields: [
    { key: "school", label: "School or college", example: "Example High School" }, { key: "exam", label: "Exam", example: "Half-yearly exam" }, { key: "date", label: "Date", type: "date", optional: true, example: "2026-09-21" },
    { key: "classes", label: "One class per line: name: roll numbers", type: "area", wide: true, example: "Class 8: 1-30\nClass 9: 1-28\nClass 10: 1-20, 25" },
    { key: "rows", label: "Rows in a room", type: "number", def: "6" }, { key: "cols", label: "Seats in a row", type: "number", def: "5" },
    { key: "rooms", label: "Room names, separated by commas", optional: true, wide: true, example: "Room 1, Room 2, Hall" },
  ],
  css: "h1{font-size:16pt;text-align:center;margin:0} p{text-align:center;margin:3pt 0} table{width:100%;border-collapse:collapse;margin-top:6pt} td{border:1px solid #555555;text-align:center;padding:7pt}",
  html: v => {
    const classes = v.classes!.split("\n").filter(l => l.trim()).map(l => { const i = l.indexOf(":"); if (i < 1) throw new Error(`Write a class like this: Class 8: 1-30 (${l.trim()})`); return { name: l.slice(0, i).trim(), rolls: rollNumbers(l.slice(i + 1)) }; });
    const rows = Number(v.rows), cols = Number(v.cols);
    if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1 || rows > 15 || cols > 12) throw new Error("Use 1 to 15 rows and 1 to 12 seats in a row.");
    const plan = seat(classes, rows, cols), names = (v.rooms ?? "").split(",").map(x => x.trim()).filter(Boolean);
    if (!plan.length) throw new Error("Add at least one roll number.");
    return plan.map((room, i) => `<h1${i ? ' style="page-break-before:always"' : ""}>${esc(v.school!)}</h1><p>${esc(v.exam!)}${v.date ? ` · ${day(v.date)}` : ""} · <b>${esc(names[i] ?? `Room ${i + 1}`)}</b> · ${room.flat().filter(Boolean).length} students</p><p>Board / teacher's desk</p><table>${room.map(r => `<tr>${r.map(c => { const [a, b] = c.split("\n"); return `<td style="width:${100 / cols}%">${c ? `<b>${esc(b!)}</b><br><small>${esc(a!)}</small>` : "&nbsp;"}</td>`; }).join("")}</tr>`).join("")}</table>`).join("");
  },
};

export const MEDICINE: Paper = {
  id: "medicine-schedule", name: "Medicine Schedule", file: "medicine-schedule", landscape: true, margin: 36,
  fields: [
    { key: "name", label: "Name", example: "Lakshmi Reddy" }, { key: "start", label: "Start date", type: "date", example: "2026-04-06" },
    { key: "list", label: "One medicine per line: name, dose, times", type: "area", wide: true, hint: "Times: morning, noon, evening, night, or a clock time. Add “before food” or “after food” at the end.", example: "Tablet A, 1 tablet, morning night, after food\nSyrup B, 5 ml, 14:00, before food" },
    { key: "phone", label: "Doctor's or emergency phone", optional: true, example: "00000 00000" }, { key: "note", label: "Notes", optional: true, wide: true },
  ],
  css: "h1{font-size:18pt;margin:0} p{margin:3pt 0} table{width:100%;border-collapse:collapse;margin-top:8pt} td,th{border:1px solid #555555;padding:7pt;text-align:left}",
  html: v => {
    const rows = v.list!.split("\n").filter(l => l.trim()).flatMap(l => {
      const [name = "", dose = "", times = "", ...food] = l.split(",").map(x => x.trim());
      const at = times.toLowerCase().match(/morning|noon|afternoon|evening|night|\d{1,2}[:.]\d{2}(?:\s*[ap]m)?|\d{1,2}\s*[ap]m/g);
      if (!name || !dose || !at) throw new Error(`Write a medicine like this: Tablet A, 1 tablet, morning night (${l.trim()})`);
      return at.map(t => ({ name, dose, t: t[0]!.toUpperCase() + t.slice(1), food: food.join(", ") }));
    });
    if (rows.length > 60) throw new Error("This is too long for one chart. Split it in two.");
    const [y, m, d] = v.start!.split("-").map(Number), date = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
    const week = Array.from({ length: 7 }, (_, i) => date.format(new Date(y!, m! - 1, d! + i)));
    return `<h1>Medicine schedule</h1><p><b>${esc(v.name!)}</b>${v.phone ? ` · Phone: ${esc(v.phone)}` : ""}</p><table><thead><tr><th>Medicine</th><th>Dose</th><th>When</th>${week.map(w => `<th>${w}</th>`).join("")}</tr></thead>${rows.map(r => `<tr><td><b>${esc(r.name)}</b></td><td>${esc(r.dose)}</td><td>${esc(r.t)}${r.food ? `<br><small>${esc(r.food)}</small>` : ""}</td>${week.map(() => "<td>&nbsp;</td>").join("")}</tr>`).join("")}</table><p>Tick a box after each dose. Follow your doctor's prescription. This chart does not check doses.</p>${v.note ? `<p>${br(v.note)}</p>` : ""}`;
  },
};

export const PAPERS: Record<string, Paper[]> = Object.fromEntries([[RENT_RECEIPT], [RENT_AGREEMENT], [BIODATA], [SEATING], [MEDICINE]].map(p => [p[0]!.id, p]));
PAPERS["letter-writer"] = LETTERS;

export const missing = (p: Paper, v: Values) => p.fields.filter(f => !f.optional && !v[f.key]?.trim()).map(f => f.label);
/** Edited text as HTML: blank lines separate paragraphs, a first line in capitals is the title. */
export function textHtml(text: string): string {
  return text.trim().split("\n").map((l, i) => !l.trim() ? '<p style="margin:0">&nbsp;</p>' : !i && l === l.toUpperCase() ? `<h1 style="text-align:center;font-size:15pt;margin:0">${esc(l)}</h1>` : `<p style="margin:0;white-space:pre-wrap">${esc(l)}</p>`).join("");
}
