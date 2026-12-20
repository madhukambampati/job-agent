export const initial = { title: "", start: "", end: "", startTime: "09:00", endTime: "10:00", zone: "local", allDay: false, location: "", description: "", reminder: "" };

function text(value: string) {
  return value.trim().replace(/\\/g, "\\\\").replace(/\r\n?|\n/g, "\\n").replace(/\p{Cc}/gu, " ").replace(/[,;]/g, "\\$&");
}

// RFC 5545 §3.1. Each continuation space consumes one byte of the next line.
function fold(line: string) {
  let result = "", length = 0;
  for (const ch of line) {
    const n = ch.codePointAt(0)!;
    const bytes = n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4;
    if (length + bytes > 75) { result += "\r\n "; length = 1; }
    result += ch;
    length += bytes;
  }
  return result;
}
const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");

function parse(date: string, time: string, utc: boolean) {
  if (!/^[1-9]\d{3}-\d\d-\d\d$/.test(date) || !/^\d\d:\d\d$/.test(time)) throw new Error("Choose a valid date and time.");
  const value = new Date(date + "T" + time + (utc ? "Z" : ""));
  if (!Number.isFinite(value.getTime())) throw new Error("Check your dates and times.");
  const wall = new Date(value.getTime() - (utc ? 0 : value.getTimezoneOffset() * 60000));
  if (wall.toISOString().slice(0, 16) !== date + "T" + time) throw new Error("This date or time does not exist in the selected time zone. Check for a daylight saving change.");
  return value;
}

export function makeCalendar(event: typeof initial, uid: string, now = new Date()) {
  const { allDay, start, end, startTime, endTime, zone, reminder } = event;
  if (!event.title.trim()) throw new Error("Enter an event title.");
  const from = parse(start, allDay ? "00:00" : startTime, allDay || zone === "utc");
  const to = parse(end, allDay ? "00:00" : endTime, allDay || zone === "utc");
  // The user picks the last day included. iCalendar stores the first day excluded.
  if (allDay) to.setUTCDate(to.getUTCDate() + 1);
  if (to <= from) throw new Error(allDay ? "The last day cannot precede the first." : "The end must be after the start.");
  if (to.getUTCFullYear() > 9999 || from.getUTCFullYear() < 1000) throw new Error("Choose dates within the supported year range.");
  const when = (date: Date) => allDay ? ";VALUE=DATE:" + stamp(date).slice(0, 8) : ":" + stamp(date);
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Toolkit//Calendar Event//EN", "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT", "UID:" + uid, "DTSTAMP:" + stamp(now),
    "DTSTART" + when(from), "DTEND" + when(to), "SUMMARY:" + text(event.title),
    ...(event.location.trim() ? ["LOCATION:" + text(event.location)] : []),
    ...(event.description.trim() ? ["DESCRIPTION:" + text(event.description)] : []),
    ...(reminder && !allDay && ["5","15","30","60","1440"].includes(reminder)
      ? ["BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT" + reminder + "M", "DESCRIPTION:" + text(event.title), "END:VALARM"] : []),
    "END:VEVENT", "END:VCALENDAR", "",
  ].map(fold).join("\r\n");
}
