import { describe, expect, it } from "vitest";
import { checklistStorage } from "../src/checklist-storage";

const done = "newcomer.plan.done";
const student = "newcomer.plan.student";

function setup() {
  const rows = new Map<string, string>();
  const db = {
    getItem: (key: string) => rows.get(key) ?? null,
    setItem: (key: string, value: string) => { rows.set(key, value); },
    removeItem: (key: string) => { rows.delete(key); },
  };
  return { rows, db, store: checklistStorage(db) };
}

describe("remembered settlement checklist", () => {
  it("keeps both tabs' independent changes even when their initial reads agree", () => {
    const { db, store } = setup();
    const other = checklistStorage(db);
    const first = store.read(), stale = other.read();
    store.save(first, { student: true, done: { bank: true, "211": true } });
    other.save(stale, { ...stale, done: { "learn-scams": true } });
    expect(store.read()).toEqual({ student: true, done: { bank: true, "211": true, "learn-scams": true } });
  });

  it("reads legacy backups without rewriting them and keeps explicit unchecks", () => {
    const { rows, db, store } = setup();
    rows.set(student, "true");
    rows.set(done, JSON.stringify({ bank: true, "work-rules": true }));
    const original = new Map(rows);
    const stale = store.read();
    expect(stale).toEqual({ student: true, done: { bank: true, "work-rules": true } });
    expect(rows).toEqual(original);
    store.save(stale, { ...stale, done: { ...stale.done, bank: false } });
    store.save(stale, { student: false, done: { ...stale.done, "211": true } });
    expect(checklistStorage(db).read()).toEqual({ student: false, done: { bank: false, "work-rules": true, "211": true } });
  });

  it("clears all checklist values while leaving the consent flag to the shared store", () => {
    const { rows, store } = setup();
    const keep = ["newcomer.plan.remember", "newcomer.hours.shifts"];
    for (const key of keep) rows.set(key, "true");
    rows.set(done, JSON.stringify({ bank: true }));
    store.save(store.read(), { student: true, done: { bank: false, "211": true } });
    for (const key of rows.keys()) expect(store.matches(key)).toBe(!keep.includes(key));
    store.clear();
    expect([...rows.keys()]).toEqual(keep);
    expect(store.read()).toEqual({ student: false, done: {} });
  });

  it("rolls back all changes when an opt-in save hits the storage quota", () => {
    const { rows, db, store } = setup();
    rows.set(done, JSON.stringify({ bank: true }));
    rows.set(done + ".bank", "false");
    const original = new Map(rows);
    const write = db.setItem;
    db.setItem = (key, value) => {
      if (key === done + ".211") throw new DOMException("Full", "QuotaExceededError");
      write(key, value);
    };
    expect(() => store.save(store.read(), { student: true, done: { bank: true, "211": true } })).toThrow();
    expect(rows).toEqual(original);
  });

  it("rejects corrupt stored progress instead of guessing which boxes to tick", () => {
    const { rows, store } = setup();
    for (const [key, raw] of [[done, "[]"], [done, '{"bank":"false"}'], [student, "1"], [done + ".bank", "null"]]) {
      rows.clear();
      rows.set(key, raw);
      expect(() => store.read()).toThrow();
    }
  });
});
