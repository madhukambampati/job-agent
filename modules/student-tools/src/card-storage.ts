import type { Card } from "./engine";

const legacy = "student.cards";
const prefix = legacy + ".row.";
type Deck = { cards: Card[] };
type Row = { order: number; card: Card };

// A Web Lock orders saves, but WebKit can still return a stale localStorage
// snapshot in the next tab. Never replace another tab's unrelated rows.
export function cardStorage(source?: Storage) {
  // Access localStorage only inside the shared store's guarded operations.
  const storage = () => source ?? localStorage;
  function rowKeys(db: Storage) {
    const keys: string[] = [];
    for (let i = 0; i < db.length; i++) {
      const key = db.key(i);
      if (key?.startsWith(prefix)) keys.push(key);
    }
    return keys;
  }
  function read(): Deck {
    const db = storage();
    const raw = db.getItem(legacy);
    const original: Card[] = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(original)) throw new Error("Invalid saved cards");
    const rows = new Map<string, Row>();
    original.forEach((card, order) => rows.set(card.id, { card, order }));
    for (const key of rowKeys(db)) {
      const value = db.getItem(key);
      if (value === null) continue;
      const row: Row = JSON.parse(value);
      if (!Number.isFinite(row.order) || key !== prefix + row.card.id) throw new Error("Invalid saved card");
      rows.set(row.card.id, row);
    }
    return { cards: [...rows.values()].sort((a, b) => a.order - b.order ||
      a.card.id.localeCompare(b.card.id)).map(row => row.card) };
  }

  function save(before: Deck, after: Deck) {
    const db = storage();
    const migrate = db.getItem(legacy) !== null;
    const old = new Map(before.cards.map(card => [card.id, card]));
    const keep = new Set(after.cards.map(card => card.id));
    const undo = new Map<string, string | null>();
    let order = 0;
    try {
      for (const card of after.cards) {
        const key = prefix + card.id;
        const raw = db.getItem(key);
        const previous = old.get(card.id);
        const position = raw === null ? order : (JSON.parse(raw) as Row).order;
        order = Math.max(order, position + 1);
        if (!(migrate && raw === null) && previous &&
            (previous === card || JSON.stringify(previous) === JSON.stringify(card))) continue;
        if (previous && !migrate && raw === null) continue; // another tab deleted this card
        db.setItem(key, JSON.stringify({ order: position, card }));
        undo.set(key, raw);
      }
      // Finish all writes before deleting anything, including legacy backups.
      for (const id of old.keys()) if (!keep.has(id)) db.removeItem(prefix + id);
      if (migrate) db.removeItem(legacy);
    } catch (error) {
      for (const [key, raw] of [...undo].reverse()) {
        if (raw === null) db.removeItem(key);
        else db.setItem(key, raw);
      }
      throw error;
    }
  }

  function clear() {
    const db = storage();
    for (const key of rowKeys(db)) db.removeItem(key);
    db.removeItem(legacy);
  }
  return { read, save, clear, matches: (key: string) => key === legacy || key.startsWith(prefix) };
}
