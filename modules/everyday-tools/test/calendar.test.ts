import { afterEach, expect, test, vi } from "vitest";
import { initial, makeCalendar, repeatedTimes } from "../src/dates/calendar";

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

const fall = { ...initial, title: "Night shift", start: "2027-11-07", end: "2027-11-07", startTime: "01:30", endTime: "02:30" };
afterEach(() => { vi.unstubAllEnvs(); });

test("Toronto requires an explicit instant for the repeated hour and rejects stale choices", () => {
  vi.stubEnv("TZ", "America/Toronto");
  const options = repeatedTimes(fall.start, fall.startTime);
  expect(options).toEqual([
    { label: "First (UTC-04:00)", value: "2027-11-07T05:30:00.000Z" },
    { label: "Second (UTC-05:00)", value: "2027-11-07T06:30:00.000Z" },
  ]);
  expect(() => makeCalendar(fall, "test")).toThrow(/occurrence of the start/);
  const early = { ...fall, startOccurrence: options[0].value };
  expect(makeCalendar(early, "test")).toContain("DTSTART:20271107T053000Z\r\nDTEND:20271107T073000Z");
  expect(makeCalendar({ ...fall, startOccurrence: options[1].value }, "test")).toContain("DTSTART:20271107T063000Z");
  expect(() => makeCalendar({ ...early, startTime: "01:31" }, "test")).toThrow(/occurrence of the start/);
});

test("the two end time occurrences are validated chronologically even if the wall clock goes backwards", () => {
  vi.stubEnv("TZ", "America/Toronto");
  const event = { ...fall, startOccurrence: "2027-11-07T05:30:00.000Z", endTime: "01:15" };
  expect(() => makeCalendar(event, "test")).toThrow(/occurrence of the end/);
  expect(() => makeCalendar({ ...event, endOccurrence: "2027-11-07T05:15:00.000Z" }, "test")).toThrow(/after the start/);
  expect(makeCalendar({ ...event, endOccurrence: "2027-11-07T06:15:00.000Z" }, "test"))
    .toContain("DTSTART:20271107T053000Z\r\nDTEND:20271107T061500Z");
});

test("UTC, all-day and ordinary times never require a choice, and nonexistent local times remain invalid", () => {
  vi.stubEnv("TZ", "America/Toronto");
  expect(repeatedTimes(fall.start, "00:30")).toEqual([]);
  expect(repeatedTimes(fall.start, "02:00")).toEqual([]);
  expect(makeCalendar({ ...fall, zone: "utc" }, "test")).toContain("DTSTART:20271107T013000Z");
  expect(makeCalendar({ ...fall, allDay: true }, "test")).toContain("DTSTART;VALUE=DATE:20271107\r\nDTEND;VALUE=DATE:20271108");
  const spring = { ...fall, start: "2027-03-14", end: "2027-03-14", startTime: "02:30", endTime: "03:30" };
  expect(() => makeCalendar(spring, "test")).toThrow(/daylight saving/);
  expect(makeCalendar({ ...spring, startTime: "01:30" }, "test")).toContain("DTSTART:20270314T063000Z\r\nDTEND:20270314T073000Z");
});

test("handles the half-hour clock shift on Lord Howe Island", () => {
  vi.stubEnv("TZ", "Australia/Lord_Howe");
  expect(repeatedTimes("2027-04-04", "01:45")).toEqual([
    { label: "First (UTC+11:00)", value: "2027-04-03T14:45:00.000Z" },
    { label: "Second (UTC+10:30)", value: "2027-04-03T15:15:00.000Z" },
  ]);
});
