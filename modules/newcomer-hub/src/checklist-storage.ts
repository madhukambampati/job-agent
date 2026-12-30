import { TASKS } from "./engine";

const student = "newcomer.plan.student";
const legacy = "newcomer.plan.done";
const steps = TASKS.map(({ id }) => ({ id, key: legacy + "." + id }));
type Plan = { student: boolean; done: Record<string, boolean> };
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function checked(raw: string): boolean {
  if (raw !== "true" && raw !== "false") throw new Error("Invalid saved checklist value");
  return raw === "true";
}

/** A tab can see an older snapshot even inside a Web Lock or when flushing on
 * pagehide. An edit must never write another step. Old backups remain a read-only
 * baseline, with each edited value (including an explicit uncheck) taking priority. */
export function checklistStorage(source?: Store) {
  // Resolve localStorage inside the shared store's guarded operations.
  const storage = () => source ?? localStorage;
  function read(): Plan {
    const db = storage();
    const done = JSON.parse(db.getItem(legacy) ?? "{}");
    if (!done || typeof done !== "object" || Array.isArray(done) ||
        Object.values(done).some(value => typeof value !== "boolean")) throw new Error("Invalid saved checklist");
    for (const { id, key } of steps) {
      const raw = db.getItem(key);
      if (raw !== null) done[id] = checked(raw);
    }
    return { student: checked(db.getItem(student) ?? "false"), done };
  }

  function save(before: Plan, after: Plan) {
    const db = storage();
    const undo = new Map<string, string | null>();
    function write(key: string, value: boolean) {
      const previous = db.getItem(key);
      db.setItem(key, String(value));
      undo.set(key, previous);
    }
    try {
      if (before.student !== after.student) write(student, after.student);
      for (const { id, key } of steps) {
        if (!!before.done[id] !== !!after.done[id]) write(key, !!after.done[id]);
      }
    } catch (error) {
      // Initial opt-in can include several steps. Leave no partial backup on quota failure.
      for (const [key, previous] of [...undo].reverse()) {
        if (previous === null) db.removeItem(key);
        else db.setItem(key, previous);
      }
      throw error;
    }
  }

  const keys = [student, legacy, ...steps.map(step => step.key)];
  function clear() {
    const db = storage();
    for (const key of keys) db.removeItem(key);
  }
  return { read, save, clear, matches: (key: string) => keys.includes(key) };
}
