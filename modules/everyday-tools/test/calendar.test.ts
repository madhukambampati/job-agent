import { expect, test } from "vitest";
import { initial, makeCalendar } from "../src/dates/calendar";

const example = { ...initial, title: "Review", start: "2028-02-29", end: "2028-02-29", zone: "utc" };
test("a day event includes the selected final day across the month boundary", () => {
  const result = makeCalendar({ ...example, allDay: true }, "example");
  expect(result).toContain("DTSTART;VALUE=DATE:20280229\r\nDTEND;VALUE=DATE:20280301");
});
test("events escape untrusted text and fold UTF-8 at 75 octets", () => {
  const result = makeCalendar({ ...example, title: "టీమ్📕".repeat(15), description: "a;b,c\\d\r\nEND:VEVENT", reminder: "15" }, "example");
  expect(result).toContain("DTSTART:20280229T090000Z\r\nDTEND:20280229T100000Z");
  expect(result).toContain("TRIGGER:-PT15M");
  expect(result).toContain("DESCRIPTION:a\\;b\\,c\\\\d\\nEND:VEVENT");
  for (const line of result.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  expect(result.replace(/\r\n /g, "")).toContain("SUMMARY:" + "టీమ్📕".repeat(15));
});
test("rejects invalid or reversed times and blank titles", () => {
  for (const bad of [{ title: "  " }, { start: "2028-02-30" }, { endTime: "08:45" }, { endTime: "09:00" }]) {
    expect(() => makeCalendar({ ...example, ...bad }, "example")).toThrow();
  }
});
