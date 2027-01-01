import { canonicalLocaleNumber } from "../format";
import { FinanceNumberField, FinanceOptions, useFinanceFormatting } from "../FinanceFormatting";
import { useSettledOperation, Button, downloadFile, inputClass } from "@platform/ui";
import { useBudget } from "../useBudget";
import { budgetTotals, type BudgetLine } from "../engine";
import { card, Note, Results } from "../ui";

let next = 0;
const id = () => `l${Date.now().toString(36)}${(next++).toString(36)}`;
const START: BudgetLine[] = [
  { id: "i1", label: "Salary or stipend", amount: "", kind: "income" },
  { id: "e1", label: "Rent", amount: "", kind: "expense", group: "Housing" },
  { id: "e2", label: "Groceries", amount: "", kind: "expense", group: "Food" },
  { id: "e3", label: "Transport", amount: "", kind: "expense", group: "Transport" },
  { id: "e4", label: "Phone and internet", amount: "", kind: "expense", group: "Bills" },
];

/** A monthly budget: income, expenses by group, and what is left. Saved only if asked. */
export default function BudgetPlanner() {
  const { money, validNumber, digits } = useFinanceFormatting();
  const { lines, remember, setRemember, setLines, changeCurrency, warning } = useBudget(START);
  const t = budgetTotals(lines.map(l => ({ ...l, amount: l.amount.trim() ? String(validNumber(canonicalLocaleNumber(l.amount, "en") ?? l.amount, { min: 0 }) ?? "invalid") : "" })), digits);
  const operation = useSettledOperation(!t.invalid.length && Number.isFinite(t.left) ? "success" : null);
  const set = (i: string, patch: Partial<BudgetLine>) => setLines(current => current.map((l) => (l.id === i ? { ...l, ...patch } : l)));
  const section = (kind: BudgetLine["kind"]) => (
    <section aria-labelledby={`b-${kind}`} className={card}>
      <h2 id={`b-${kind}`} className="font-semibold">{kind === "income" ? "Income" : "Expenses"}</h2>
      <ul className="space-y-2">
        {lines.filter((l) => l.kind === kind).map((l) => (
          <li key={l.id} className="flex flex-wrap items-end gap-2">
            <label className="min-w-40 flex-1 text-xs font-medium text-muted-foreground">Item
              <input className={inputClass} value={l.label} onChange={(e) => set(l.id, { label: e.target.value })} />
            </label>
            {kind === "expense" && <label className="w-32 text-xs font-medium text-muted-foreground">Group
              <input className={inputClass} value={l.group ?? ""} onChange={(e) => set(l.id, { group: e.target.value })} />
            </label>}
            <FinanceNumberField className="w-40" label={`Amount for ${l.label || "item"}`} min={0} required={false} value={canonicalLocaleNumber(l.amount, "en") ?? l.amount} onChange={amount => { if (amount.trim()) operation.change(); else operation.cancel(); set(l.id, { amount }); }} />
            <Button variant="ghost" aria-label={`Remove ${l.label || "item"}`} onClick={() => setLines(current => current.filter((x) => x.id !== l.id))}>×</Button>
          </li>
        ))}
      </ul>
      <Button onClick={() => setLines(current => current.length >= 200 ? current : [...current, { id: id(), label: "", amount: "", kind, group: kind === "expense" ? "" : undefined }])} disabled={lines.length >= 200}>Add {kind === "income" ? "income" : "expense"}</Button>
    </section>
  );
  const exportCsv = () => downloadFile("budget.csv", ["Type,Item,Group,Amount", ...lines.map((l) => [l.kind, l.label, l.group ?? "", l.amount].map((v) => `"${String(v).replace(/"/g, '""').replace(/^([=+\-@\t\r])/, "'$1")}"`).join(","))].join("\n"), "text/csv;charset=utf-8");
  return (
    <div className="space-y-4">
      <FinanceOptions onCurrencyChange={changeCurrency} />
      {warning && <p role="alert" className="text-sm text-destructive" lang="en">{warning}</p>}
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        <span>Remember this budget on this device <span className="block text-xs text-muted-foreground">Off by default. Turning it off deletes the saved copy.</span></span>
      </label>
      {section("income")}
      {section("expense")}
      {t.invalid.length > 0 && <p role="alert" className="text-sm text-destructive">{t.invalid.length} amount{t.invalid.length === 1 ? " is invalid" : "s are invalid"} and left out of the totals. Enter zero or a positive number.</p>}
      <Results label="Budget totals" items={[["Income", money(t.income)], ["Expenses", money(t.expenses)], [t.left < 0 ? "Over budget by" : "Left over", money(Math.abs(t.left))]]} />
      {t.byGroup.length > 0 && (
        <section aria-labelledby="groups" className={card}>
          <h2 id="groups" className="font-semibold">Expenses by group</h2>
          <ul className="space-y-1 text-sm">
            {t.byGroup.map((g) => (
              <li key={g.group}>
                <div className="flex justify-between"><span>{g.group}</span><span className="tabular-nums">{money(g.amount)} ({Math.round(g.share * 100)}%)</span></div>
                <div className="h-2 rounded bg-muted" aria-hidden="true"><div className="h-2 rounded bg-primary" style={{ width: `${g.share * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex gap-2"><Button onClick={exportCsv}>Download CSV</Button><Button variant="ghost" onClick={() => { if (window.confirm("Clear the whole budget?")) setLines(() => START); }}>Start over</Button></div>
      <Note>Enter amounts for one month in any currency. Nothing is sent anywhere.</Note>
    </div>
  );
}
