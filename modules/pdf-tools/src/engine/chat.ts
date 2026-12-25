/** Reads a chat exported as text by the messaging app itself, and lays it out as HTML for the PDF writer. */
import { DocxError } from "./docx";

export interface Message { at: Date; who: string; text: string; files: string[] }
export type DateOrder = "auto" | "dmy" | "mdy";

const MARKS = /[\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
// "[25/12/2026, 9:41:05 PM] Name: text" and "25/12/2026, 21:41 - Name: text"
const HEAD = /^\[?(\d{1,4})[./-](\d{1,2})[./-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([ap])?\.?\s?(?:m\.?)?\]?\s*(?:[-–]\s+)?(.*)$/i;
const FILE = /<attached:\s*([^<>]+)>|(?:^|\s)([^\s:/\\]+\.\w{2,5}) \([^()]{3,40}\)$/;

export function readChat(source: string, order: DateOrder = "auto"): Message[] {
  const lines = source.replace(MARKS, "").replace(/\r\n?/g, "\n").replace(/[\u202F\u00A0]/g, " ").split("\n");
  const heads = lines.map(l => /^\[?\d/.test(l) ? HEAD.exec(l) : null);
  let mdy = order === "mdy";
  if (order === "auto") {
    const pairs = heads.filter(h => h && h[1]!.length < 3);
    mdy = pairs.some(h => Number(h![2]) > 12) && !pairs.some(h => Number(h![1]) > 12);
  }
  const out: Message[] = [];
  lines.forEach((line, i) => {
    const h = heads[i];
    let at: Date | undefined;
    if (h) {
      const n = h.slice(1, 7).map(Number), ymd = h[1]!.length === 4;
      const [y, m, d] = ymd ? [n[0]!, n[1]!, n[2]!] : mdy ? [n[2]!, n[0]!, n[1]!] : [n[2]!, n[1]!, n[0]!];
      const half = h[7]?.toLowerCase(), hour = half ? n[3]! % 12 + (half === "p" ? 12 : 0) : n[3]!;
      const date = new Date(y < 100 ? 2000 + y : y, m - 1, d, hour, n[4]!, n[5] || 0);
      if (date.getMonth() === m - 1 && date.getDate() === d && hour < 24 && n[4]! < 60) at = date;
    }
    if (!at) { const last = out.at(-1); if (last) { last.text += `\n${line}`; } return; }
    const rest = h![8]!, colon = rest.indexOf(": ");
    const named = colon > 0 && colon <= 80 ? colon : rest.endsWith(":") && rest.length <= 80 ? rest.length - 1 : -1;
    out.push({ at, who: named > 0 ? rest.slice(0, named) : "", text: named > 0 ? rest.slice(named + 1).trimStart() : rest, files: [] });
  });
  for (const m of out) {
    m.text = m.text.trimEnd();
    const [first = "", ...more] = m.text.split("\n"), f = FILE.exec(first);
    if (f) { m.files.push((f[1] ?? f[2]!).trim()); m.text = [first.replace(FILE, "").trim(), ...more].join("\n").trim(); }
  }
  if (out.length < 1) throw new DocxError("No messages were found. In the chat, use Export chat, then choose the .txt or .zip file it makes.");
  return out;
}

export const peopleIn = (chat: Message[]) => [...new Set(chat.map(m => m.who).filter(Boolean))];

export interface ChatOptions { me: string; title: string; from?: string; to?: string; hideNumbers: boolean; pictures: Set<string>; locale?: string }
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const COLOURS = ["0B6B5B", "8A3FA0", "B0461E", "1F5FA8", "7A6200", "A02A55", "3D6B1F", "4C4FB0"];
/** Keeps the last two digits, so different people can still be told apart. */
export const maskNumbers = (s: string) => s.replace(/\+?\d[\d\s().-]{7,}\d/g, m => { const d = m.replace(/\D/g, ""); return d.length >= 9 && d.length <= 15 ? `••••••${d.slice(-2)}` : m; });

export function chatHtml(chat: Message[], o: ChatOptions): { html: string; count: number; missing: number } {
  const start = o.from ? new Date(`${o.from}T00:00:00`) : null, end = o.to ? new Date(`${o.to}T23:59:59`) : null;
  const list = chat.filter(m => (!start || m.at >= start) && (!end || m.at <= end));
  if (!list.length) throw new DocxError("There are no messages between these dates.");
  const tidy = (s: string) => esc(o.hideNumbers ? maskNumbers(s) : s);
  const day = new Intl.DateTimeFormat(o.locale, { dateStyle: "full" }), time = new Intl.DateTimeFormat(o.locale, { timeStyle: "short" });
  const people = peopleIn(chat);
  let html = `<h1>${tidy(o.title)}</h1><p class="sum">${esc(day.format(list[0]!.at))} – ${esc(day.format(list.at(-1)!.at))} · ${list.length} messages</p>`, last = "", missing = 0;
  for (const m of list) {
    const d = day.format(m.at);
    if (d !== last) { html += `<h2>${esc(d)}</h2>`; last = d; }
    const when = esc(time.format(m.at));
    if (!m.who) { html += `<p class="sys">${tidy(m.text)} · ${when}</p>`; continue; }
    const pics = m.files.filter(f => o.pictures.has(f)), other = m.files.filter(f => !o.pictures.has(f));
    missing += other.length;
    const body = [m.text && tidy(m.text).replace(/\n/g, "<br>"), ...other.map(f => `<i>[${tidy(f)}]</i>`)].filter(Boolean).join("<br>");
    const mine = m.who === o.me;
    html += `<div class="${mine ? "me" : "them"}"><p class="who" style="color:#${COLOURS[Math.max(0, people.indexOf(m.who)) % COLOURS.length]}"><b>${tidy(m.who)}</b> <small>${when}</small></p>${body ? `<p class="msg">${body}</p>` : ""}${pics.map(f => `<p class="msg"><img src="${esc(f)}" alt="" style="width:210px"></p>`).join("")}</div>`;
  }
  return { html, count: list.length, missing };
}
export const CHAT_CSS = "h1{font-size:18pt;margin:0} h2{font-size:10pt;text-align:center;color:#555555;margin:12pt 0 4pt} .sum{color:#555555;margin:2pt 0 6pt} .sys{text-align:center;font-size:9pt;color:#666666;margin:3pt 40pt} .who{margin:5pt 0 0;page-break-after:avoid} small{color:#777777} .msg{margin:0} .them{margin-right:70pt} .me{margin-left:70pt} .me p{background-color:#E7F6EC}";
