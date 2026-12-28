import { useLayoutEffect, useRef, useState } from "react";
import { commitRemembered, useToolText } from "@platform/ui";
import { decodePlan, empty, type Planner } from "./model";
import { concurrentPosts, storedPlan } from "./calendarStorage";

const storageKey = "studio.creator.planner";
const unavailable = "The saved plan is unavailable. It has not been replaced.";
const removed = "The saved copy was deleted from this device.";

function readPlan() {
  const raw = localStorage.getItem(storageKey);
  return raw === null ? null : decodePlan(raw);
}
function initial() {
  try {
    const plan = readPlan();
    return { plan: plan ?? empty(), remember: !!plan, warning: "" };
  } catch {
    return { plan: empty(), remember: false, warning: unavailable };
  }
}

export function usePlanner() {
  const tx = useToolText();
  const [{ plan, remember, warning }, set] = useState(initial);
  const lastAdd = useRef<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [clears, revoke] = useState(0);

  useLayoutEffect(() => {
    if (!remember) return;
    let active = true;
    function sync() {
      try {
        const latest = readPlan();
        if (latest === null) {
          set({ plan: empty(), remember: false, warning: removed });
          revoke(n => n + 1);
        } else {
          set(current => !current.remember || JSON.stringify(current.plan) === JSON.stringify(latest)
            ? current : { plan: latest, remember: true, warning: "" });
        }
      } catch {
        set(current => ({ ...current, warning: unavailable }));
      }
    }
    function changed(e: StorageEvent) {
      if (e.storageArea !== localStorage || (e.key !== null && e.key !== storageKey)) return;
      const { oldValue, newValue } = e;
      if (!newValue) lastAdd.current = null;
      if (oldValue && newValue && lastAdd.current === oldValue) {
        // Only the tab whose own add was overwritten may repair the pair.
        // Recheck storage inside the lock so a later remove or clear wins.
        void commitRemembered(() => {
          if (!active || lastAdd.current !== oldValue) return;
          lastAdd.current = null;
          if (localStorage.getItem(storageKey) === newValue) {
            const merged = concurrentPosts(oldValue, newValue);
            if (merged) localStorage.setItem(storageKey, storedPlan(merged));
          }
          sync();
        }).catch(() => {
          if (active) set(current => ({ ...current, warning: "Could not update device storage. Export a copy before leaving." }));
        });
      } else sync();
    }
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", sync);
    sync();
    return () => {
      active = false;
      lastAdd.current = null;
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", sync);
    };
  }, [remember]);

  // Apply one user action to the latest plan. Neither receiving a storage event nor
  // finding a missing key is permission to write the previous calendar back.
  async function change(apply: (current: Planner) => Planner | null, { keep = remember, append = false }: { keep?: boolean; append?: boolean } = {}) {
    function commit() {
      const raw = remember || keep ? localStorage.getItem(storageKey) : null;
      const saved = raw === null ? null : decodePlan(raw);
      const cleared = remember && !saved;
      const current = remember ? saved ?? empty() : plan;
      if (!remember && saved && !confirm(tx("A different plan exists on this device. Replace it?"))) return false;
      const next = apply(current);
      if (cleared) revoke(n => n + 1);
      if (next && !cleared) {
        if (keep) {
          const value = storedPlan(next, append && raw ? raw : undefined);
          localStorage.setItem(storageKey, value);
          lastAdd.current = append ? value : null;
        } else if (remember) {
          localStorage.removeItem(storageKey);
          lastAdd.current = null;
        }
      }
      set({ plan: next ?? current, remember: !cleared && (next ? keep : remember), warning: cleared ? removed : "" });
      return !!next;
    }
    try {
      // Changing consent is one synchronous key operation. It must finish before
      // the user can leave the page. Serialize subsequent edits across tabs.
      if (!remember || !keep || !navigator.locks) return commit();
      setSaving(true);
      return await commitRemembered(commit);
    } catch {
      set(current => ({ ...current, warning: "Could not update device storage. Export a copy before leaving." }));
      return false;
    } finally {
      setSaving(false);
    }
  }
  return { plan, remember, storageWarning: warning, change, saving, clears };
}
