import { useLayoutEffect, useState } from "react";
import { useFinanceFormatting } from "./FinanceFormatting";
import type { BudgetLine } from "./engine";

const consentKey = "finance.budget.remember";
const linesKey = "finance.budget.lines";
const currencyKey = "finance.budget.currency";
type Saved = { lines: BudgetLine[]; currency: string };

function readSaved(defaultCurrency: string): Saved | null {
  if (localStorage.getItem(consentKey) !== "true") return null;
  const raw = localStorage.getItem(linesKey);
  if (raw === null) return null;
  const lines = JSON.parse(raw);
  if (!Array.isArray(lines) || !lines.every(l => l && typeof l.id === "string" &&
    typeof l.label === "string" && typeof l.amount === "string" &&
    (l.kind === "income" || l.kind === "expense") && (l.group === undefined || typeof l.group === "string"))) {
    throw new Error("Invalid saved budget.");
  }
  // Older budgets only stored the lines. An empty currency explicitly means amount only.
  const currency = localStorage.getItem(currencyKey);
  return { lines, currency: currency !== null && /^(?:[A-Z]{3})?$/.test(currency) ? currency : defaultCurrency };
}

/** Only explicit edits write to storage. Reading another tab's changes must never echo them back. */
export function useBudget(initial: BudgetLine[]) {
  const { currency, setCurrency } = useFinanceFormatting();
  const [defaultCurrency] = useState(currency);
  const [saved, setSaved] = useState(() => {
    try { return readSaved(defaultCurrency); } catch { return null; }
  });
  const [draft, setDraft] = useState(initial);
  const [warning, warn] = useState("");
  const lines = saved?.lines ?? draft;

  useLayoutEffect(() => {
    if (!saved) return;
    setCurrency(saved.currency);
    const sync = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || (event.key !== null && !event.key.startsWith("finance.budget."))) return;
      try {
        const latest = readSaved(defaultCurrency);
        if (!latest) {
          setDraft(initial);
          setCurrency(defaultCurrency);
        }
        setSaved(latest);
      } catch {
        warn("Could not read the saved budget. Reload before making further edits.");
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [saved, defaultCurrency, initial, setCurrency]);

  function remember(enabled: boolean) {
    try {
      if (enabled) {
        if (readSaved(defaultCurrency) && !window.confirm("Replace the budget saved in another tab with this one?")) return;
        localStorage.setItem(currencyKey, currency);
        localStorage.setItem(linesKey, JSON.stringify(lines));
        localStorage.setItem(consentKey, "true");
        setSaved({ currency, lines });
      } else {
        localStorage.removeItem(consentKey);
        localStorage.removeItem(linesKey);
        localStorage.removeItem(currencyKey);
        setDraft(lines);
        setSaved(null);
      }
      warn("");
    } catch {
      warn("Could not change the saved budget. Check your browser storage settings.");
    }
  }

  function edit(change: (current: BudgetLine[]) => BudgetLine[], newCurrency?: string) {
    if (!saved) {
      setDraft(change(draft));
      if (newCurrency !== undefined) setCurrency(newCurrency);
      return;
    }
    try {
      // A storage event may still be queued. Recheck consent and patch the latest lines by ID.
      const current = readSaved(defaultCurrency);
      if (!current) {
        setSaved(null);
        setDraft(change(initial));
        setCurrency(newCurrency ?? defaultCurrency);
        return;
      }
      const next = { lines: change(current.lines), currency: newCurrency ?? current.currency };
      if (newCurrency !== undefined) localStorage.setItem(currencyKey, newCurrency);
      else localStorage.setItem(linesKey, JSON.stringify(next.lines));
      setSaved(next);
      warn("");
    } catch {
      warn("This edit could not be saved. Check your browser storage settings.");
    }
  }

  return {
    lines, warning, remember: !!saved, setRemember: remember,
    setLines: (change: (current: BudgetLine[]) => BudgetLine[]) => edit(change),
    changeCurrency: (value: string) => edit(lines => lines, value),
  };
}
