export const initial = { title: "", start: "", end: "", startTime: "09:00", endTime: "10:00", startOccurrence: "", endOccurrence: "", zone: "local", allDay: false, location: "", description: "", reminder: "" };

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

// A local Date uses the first instant when the clock repeats. Find the later
// instant using the actual offset change (some zones shift by 30 minutes).
function candidates(date: string, time: string, utc: boolean): Date[] {
  const wall = date + "T" + time;
  if (!/^[1-9]\d{3}-\d\d-\d\dT\d\d:\d\d$/.test(wall)) return [];
  const first = new Date(wall + (utc ? "Z" : ""));
  if (!Number.isFinite(first.getTime())) return [];
  const matches = (instant: Date) => {
    const offset = utc ? 0 : instant.getTimezoneOffset();
    return new Date(instant.getTime() - offset * 60_000).toISOString().slice(0, 16) === wall;
  };
  if (!matches(first)) return []; // Invalid dates and times skipped by a forward transition.
  if (utc) return [first];
  const nextOffset = new Date(first.getTime() + 86_400_000).getTimezoneOffset();
  const shift = nextOffset - first.getTimezoneOffset();
  if (shift <= 0) return [first];
  const second = new Date(first.getTime() + shift * 60_000);
  return matches(second) ? [first, second] : [first];
}

export function repeatedTimes(date: string, time: string) {
  const times = candidates(date, time, false);
  if (times.length < 2) return [];
  const pad = (n: number) => String(n).padStart(2, "0");
  return times.map((instant, index) => {
    const minutes = -instant.getTimezoneOffset();
    const offset = (minutes < 0 ? "-" : "+") + pad(Math.floor(Math.abs(minutes) / 60)) + ":" + pad(Math.abs(minutes) % 60);
    return { value: instant.toISOString(), label: (index === 0 ? "First" : "Second") + " (UTC" + offset + ")" };
  });
}

function parse(date: string, time: string, utc: boolean, occurrence: string, field: "start" | "end") {
  if (!date || !time) throw new Error("Choose a valid date and time.");
  const times = candidates(date, time, utc);
  if (!times.length) throw new Error("This date or time does not exist in the selected time zone. Check for a daylight saving change.");
  if (times.length === 1) return times[0];
  const chosen = times.find(instant => instant.toISOString() === occurrence);
  if (!chosen) throw new Error("Choose the first or second occurrence of the " + field + " time.");
  return chosen;
}

export function makeCalendar(event: typeof initial, uid: string, now = new Date()) {
  const { allDay, start, end, startTime, endTime, zone, reminder } = event;
  if (!event.title.trim()) throw new Error("Enter an event title.");
  const from = parse(start, allDay ? "00:00" : startTime, allDay || zone === "utc", event.startOccurrence, "start");
  const to = parse(end, allDay ? "00:00" : endTime, allDay || zone === "utc", event.endOccurrence, "end");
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
