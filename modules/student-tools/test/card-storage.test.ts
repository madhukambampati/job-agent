import { describe, expect, it } from "vitest";
import { cardStorage } from "../src/card-storage";
import type { Card } from "../src/engine";

class MemoryStorage implements Storage {
  readonly entries = new Map<string, string>();
  failOn = "";
  get length() { return this.entries.size; }
  clear() { this.entries.clear(); }
  getItem(key: string) { return this.entries.get(key) ?? null; }
  // Browser key enumeration can differ from the user's deck order.
  key(index: number) { return [...this.entries.keys()].sort()[index] ?? null; }
  removeItem(key: string) { this.entries.delete(key); }
  setItem(key: string, value: string) {
    if (key === this.failOn) throw new DOMException("Full", "QuotaExceededError");
    this.entries.set(key, String(value));
  }
}

const legacy = "student.cards";
const row = (card: Card) => "student.cards.row." + card.id;
const card = (id: string): Card => ({ id, front: "Question " + id, back: "Answer " + id, box: 0, due: 0 });
const a = card("a"), b = card("b"), c = card("c");

describe("remembered flashcards", () => {
  it("keeps both inserts when two tabs save from the same empty deck", () => {
    const storage = new MemoryStorage();
    const first = cardStorage(storage), second = cardStorage(storage);
    const left = first.read(), right = second.read();
    first.save(left, { cards: [a] });
    second.save(right, { cards: [b] });
    const saved = cardStorage(storage).read().cards;
    expect(saved).toHaveLength(2);
    expect(saved).toEqual(expect.arrayContaining([a, b]));
  });

  it("a stale append preserves another tab's edit and does not restore a deleted card", () => {
    const storage = new MemoryStorage(), db = cardStorage(storage);
    db.save(db.read(), { cards: [a, b] });
    const other = cardStorage(storage), stale = other.read();
    const edited = { ...b, front: "Revised", due: 1234, box: 2 };
    db.save(db.read(), { cards: [edited] });
    other.save(stale, { cards: [...stale.cards, c] });
    expect(cardStorage(storage).read().cards).toEqual([edited, c]);
    expect(storage.getItem(row(a))).toBeNull();
  });

  it("editing a card deleted by another tab does not recreate it", () => {
    const storage = new MemoryStorage(), db = cardStorage(storage);
    db.save(db.read(), { cards: [a, b] });
    const other = cardStorage(storage), stale = other.read();
    db.save(db.read(), { cards: [b] });
    other.save(stale, { cards: [{ ...a, front: "Late edit" }, b] });
    expect(cardStorage(storage).read().cards).toEqual([b]);
  });

  it("preserves deck order through a reload, edit and append", () => {
    const storage = new MemoryStorage(), db = cardStorage(storage);
    db.save(db.read(), { cards: [c, a] });
    const before = cardStorage(storage).read();
    expect(before.cards).toEqual([c, a]);
    const updated = { ...c, back: "Updated" };
    db.save(before, { cards: [updated, a, b] });
    expect(cardStorage(storage).read().cards).toEqual([updated, a, b]);
  });

  it("reads a legacy deck without writing and migrates it on the next save", () => {
    const storage = new MemoryStorage();
    storage.setItem(legacy, JSON.stringify([b, a]));
    const db = cardStorage(storage), before = db.read();
    expect(before.cards).toEqual([b, a]);
    expect(storage.length).toBe(1);
    expect(storage.getItem(legacy)).toBe(JSON.stringify([b, a]));
    db.save(before, { cards: [...before.cards, c] });
    expect(storage.getItem(legacy)).toBeNull();
    for (const item of [b, a, c]) expect(storage.getItem(row(item))).not.toBeNull();
    expect(cardStorage(storage).read().cards).toEqual([b, a, c]);
  });

  it("matches and clears card values while leaving consent and unrelated keys intact", () => {
    const storage = new MemoryStorage(), db = cardStorage(storage);
    const keep = ["student.cards.remember", "student.cards.rowboat", "other"];
    for (const key of keep) storage.setItem(key, "true");
    db.save(db.read(), { cards: [a, b, c] });
    storage.setItem(legacy, JSON.stringify([a]));
    for (const key of [legacy, row(a), row(b), row(c)]) expect(db.matches(key)).toBe(true);
    for (const key of keep) expect(db.matches(key)).toBe(false);
    db.clear();
    expect([...storage.entries.keys()]).toEqual(keep);
    expect(db.read().cards).toEqual([]);
  });

  it("rolls back partially written rows if the deck exceeds quota", () => {
    const storage = new MemoryStorage(), db = cardStorage(storage);
    db.save(db.read(), { cards: [a] });
    const original = new Map(storage.entries);
    storage.failOn = row(c);
    expect(() => db.save(db.read(), { cards: [{ ...a, back: "Changed" }, b, c] })).toThrow();
    expect(storage.entries).toEqual(original);
    expect(cardStorage(storage).read().cards).toEqual([a]);
  });

  it("keeps the legacy deck usable if migration runs out of space", () => {
    const storage = new MemoryStorage();
    storage.setItem(legacy, JSON.stringify([a, b]));
    const db = cardStorage(storage), original = new Map(storage.entries);
    storage.failOn = row(b);
    expect(() => db.save(db.read(), { cards: [a, b, c] })).toThrow();
    expect(storage.entries).toEqual(original);
    expect(cardStorage(storage).read().cards).toEqual([a, b]);
  });
});
