import { useLayoutEffect, useState } from "react";
import { commitRemembered, useToolText } from "@platform/ui";
import { decodePlan, empty, type Planner } from "./model";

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
  const [saving, setSaving] = useState(false);
  const [clears, revoke] = useState(0);

  useLayoutEffect(() => {
    if (!remember) return;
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
      if (e.storageArea === localStorage && (e.key === null || e.key === storageKey)) sync();
    }
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", sync);
    sync();
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", sync);
    };
  }, [remember]);

  // Apply one user action to the latest plan. Neither receiving a storage event nor
  // finding a missing key is permission to write the previous calendar back.
  async function change(apply: (current: Planner) => Planner | null, keep = remember) {
    function commit() {
      const saved = remember || keep ? readPlan() : null;
      const cleared = remember && !saved;
      const current = remember ? saved ?? empty() : plan;
      if (!remember && saved && !confirm(tx("A different plan exists on this device. Replace it?"))) return false;
      const next = apply(current);
      if (cleared) revoke(n => n + 1);
      if (next && !cleared) {
        if (keep) localStorage.setItem(storageKey, JSON.stringify(next));
        else if (remember) localStorage.removeItem(storageKey);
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
