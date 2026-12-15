import { useMemo, useState } from "react";
import { Button, downloadFile, inputClass, useRememberedDraft } from "@platform/ui";
import { ExpenseError, formatExpenseAmount, parseGroup, summarise, toCents, toCsv, type Expense, type Group, type SplitMode } from "../expenses";
import { card, Note } from "../ui";
import { FinanceNumberField, useFinanceFormatting } from "../FinanceFormatting";
import { currencyDigits, formatAmount, parseCanonicalNumber } from "../format";

let seq = 0;
const newId = (p: string) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

const START: Group = { version: 1, currency: "USD", people: [{ id: "p1", name: "Person 1" }, { id: "p2", name: "Person 2" }, { id: "p3", name: "Person 3" }], expenses: [] };
const COMMON = ["USD", "EUR", "GBP", "INR", "CAD", "AUD", "NZD", "SGD", "AED", "JPY", "CNY", "ZAR"];
const ALL = (() => {
  try { return (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("currency") ?? COMMON; } catch { return COMMON; }
})();
const MODES: Record<SplitMode, string> = { equal: "Equally", shares: "By shares", percent: "By percentages", exact: "By exact amounts" };

interface Draft { id: string | null; description: string; amount: string; payer: string; mode: SplitMode; split: Record<string, string> }

/** Shared expenses, recorded repayments and suggested payments to settle the remaining balances. */
export default function SharedExpenses() {
  const { formatLocale } = useFinanceFormatting();
  const { value: group, setValue: setGroup, remember, setRemember, warning } =
    useRememberedDraft<Group>("finance.expenses.group", START, "finance.expenses.remember", "true");
  const precision = group.precision ?? 2;
  const localCents = (raw: string) => { const n = parseCanonicalNumber(raw); return n === null ? null : toCents(/e/i.test(raw) ? String(n) : raw, precision); };
  const inputAmount = (n: number) => formatExpenseAmount(n, precision);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [payment, setPayment] = useState<{ from: string; to: string; amount: string } | null>(null);
  const [problem, setProblem] = useState("");
  const [newName, setNewName] = useState("");
  const s = useMemo(() => summarise(group), [group]);
  const cur = (cents: number) => {
    try { return formatAmount(inputAmount(cents), formatLocale, group.currency, precision); } catch { return `${inputAmount(cents)} ${group.currency}`; }
  };
  const nameOf = (id: string) => group.people.find((p) => p.id === id)?.name ?? "?";
  const taken = (name: string, except?: string) => group.people.some((p) => p.id !== except && p.name.trim().toLowerCase() === name.trim().toLowerCase());

  const addPerson = () => {
    const n = newName.trim();
    if (!n) return setProblem("Enter a name.");
    if (taken(n)) return setProblem(`There is already someone called ${n}. Use a different name.`);
    if (group.people.length >= 50) return setProblem("A group can have up to 50 people.");
    setGroup({ ...group, people: [...group.people, { id: newId("p"), name: n.slice(0, 60) }] });
    setNewName(""); setProblem("");
  };
  const rename = (id: string, name: string) => setGroup({ ...group, people: group.people.map((p) => (p.id === id ? { ...p, name: name.slice(0, 60) } : p)) });
  const removePerson = (id: string) => {
    if (group.settlements?.some((p) => p.from === id || p.to === id)) return setProblem(`${nameOf(id)} is part of a payment record. Delete those records first.`);
    if (group.expenses.some((e) => e.payer === id || (e.split[id] ?? 0) > 0)) return setProblem(`${nameOf(id)} is part of an expense. Edit or delete those expenses first.`);
    setGroup({ ...group, people: group.people.filter((p) => p.id !== id) }); setProblem("");
  };

  const startNew = () => setDraft({ id: null, description: "", amount: "", payer: group.people[0]?.id ?? "", mode: "equal", split: Object.fromEntries(group.people.map((p) => [p.id, "1"])) });
  const startEdit = (e: Expense) => setDraft({
    id: e.id, description: e.description, amount: inputAmount(e.amount), payer: e.payer, mode: e.mode,
    split: Object.fromEntries(group.people.map((p) => [p.id, e.mode === "exact" ? inputAmount(e.split[p.id] ?? 0) : String(e.split[p.id] ?? 0)])),
  });
  const saveDraft = () => {
    if (!draft) return;
    const amount = localCents(draft.amount);
    if (amount === null || amount <= 0) return setProblem(`Enter a positive amount with no more than ${precision} decimal places.`);
    const split: Record<string, number> = {};
    for (const p of group.people) {
      const raw = (draft.split[p.id] ?? "").trim();
      if (draft.mode === "equal") { split[p.id] = raw === "1" ? 1 : 0; continue; }
      if (!raw) { split[p.id] = 0; continue; }
      const v = draft.mode === "exact" ? localCents(raw) : parseCanonicalNumber(raw);
      if (v === null || !Number.isFinite(v) || v < 0) return setProblem(`Check the value for ${p.name}.`);
      split[p.id] = v;
    }
    const e: Expense = { id: draft.id ?? newId("e"), description: draft.description.trim().slice(0, 120) || "Expense", amount, payer: draft.payer, mode: draft.mode, split };
    const check = summarise({ people: group.people, expenses: [e], precision });
    if (check.errors.length) return setProblem(check.errors[0]!);
    if (!draft.id && group.expenses.length >= 1000) return setProblem("A group can have up to 1000 expenses.");
    setGroup({ ...group, expenses: draft.id ? group.expenses.map((x) => (x.id === draft.id ? e : x)) : [...group.expenses, e] });
    setDraft(null); setProblem("");
  };

  const open = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 2_000_000) return setProblem("That file is too large to be a shared-expenses file.");
    try { setGroup(parseGroup(await f.text())); setProblem(""); setDraft(null); setPayment(null); } catch (err) { setProblem(err instanceof ExpenseError ? err.message : "That file couldn't be read."); }
  };

  const recordPayment = () => {
    if (!payment) return;
    const amount = localCents(payment.amount);
    if (amount === null || amount <= 0 || payment.from === payment.to || !group.people.some((p) => p.id === payment.from) || !group.people.some((p) => p.id === payment.to)) return setProblem("Choose two different people and a positive payment amount.");
    if ((group.settlements?.length ?? 0) >= 1000) return setProblem("A group can have up to 1000 payment records.");
    setGroup({ ...group, settlements: [...(group.settlements ?? []), { id: newId("payment"), from: payment.from, to: payment.to, amount }] });
    setPayment(null); setProblem("");
  };

  return (
    <div className="space-y-4">
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        <span>Remember this group on this device <span className="block text-xs text-muted-foreground">Off by default. Turning it off deletes the saved copy.</span></span>
      </label>

      {warning && <p role="alert">{warning}</p>}
      <section aria-labelledby="se-people" className={card}>
        <h2 id="se-people" className="font-semibold">People</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {group.people.map((p, i) => (
            <li key={p.id} className="flex items-end gap-2">
              <label className="flex-1 text-xs font-medium text-muted-foreground">Name of person {i + 1}
                <input className={inputClass} value={p.name} aria-invalid={!p.name.trim() || taken(p.name, p.id)} onChange={(e) => rename(p.id, e.target.value)} />
              </label>
              {group.people.length > 2 && <Button variant="ghost" aria-label={`Remove ${p.name || `person ${i + 1}`}`} onClick={() => removePerson(p.id)}>×</Button>}
            </li>
          ))}
        </ul>
        {group.people.some((p, _, all) => !p.name.trim() || all.some((q) => q.id !== p.id && q.name.trim().toLowerCase() === p.name.trim().toLowerCase())) && (
          <p role="alert" className="text-sm text-destructive">Every person needs a name, and names must be different.</p>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-medium text-muted-foreground">New person
            <input className={inputClass} value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addPerson(); }} />
          </label>
          <Button variant="secondary" onClick={addPerson}>Add person</Button>
          <label className="ms-auto text-xs font-medium text-muted-foreground">Currency
            <select className={inputClass} value={group.currency} onChange={(e) => {
              const digits = currencyDigits(e.target.value), empty = !group.expenses.length && !group.settlements?.length;
              setGroup({ ...group, currency: e.target.value, ...(empty ? { version: 2, precision: digits } : {}) }); setDraft(null); setPayment(null);
            }}>
              {[...new Set([...COMMON, ...ALL])].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>
        {precision !== currencyDigits(group.currency) && <p className="text-xs text-muted-foreground">This group keeps its original {precision}-decimal precision so existing records are unchanged. Start an empty group to use this currency's usual precision. Changing the currency label does not convert amounts.</p>}
      </section>

      <section aria-labelledby="se-expenses" className={card}>
        <h2 id="se-expenses" className="font-semibold">Expenses</h2>
        {group.expenses.length === 0 ? <p className="text-sm text-muted-foreground">No expenses yet.</p> : (
          <ul aria-label="Expenses" className="divide-y text-sm">
            {group.expenses.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="min-w-0 flex-1"><span className="font-medium">{e.description}</span> <span className="text-muted-foreground">· paid by {nameOf(e.payer)} · split {MODES[e.mode].toLowerCase()}</span></span>
                <span className="font-semibold tabular-nums">{cur(e.amount)}</span>
                <Button variant="ghost" onClick={() => startEdit(e)} aria-label={`Edit ${e.description}`}>Edit</Button>
                <Button variant="ghost" onClick={() => setGroup({ ...group, expenses: group.expenses.filter((x) => x.id !== e.id) })} aria-label={`Delete ${e.description}`}>Delete</Button>
              </li>
            ))}
          </ul>
        )}
        {!draft && <Button onClick={startNew}>Add expense</Button>}
        {draft && (
          <form aria-label={draft.id ? "Edit expense" : "New expense"} className="space-y-3 rounded-xl border p-3" onSubmit={(e) => { e.preventDefault(); saveDraft(); }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-muted-foreground">Description
                <input className={inputClass} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </label>
              <FinanceNumberField label={`Amount (${group.currency})`} min={0} required={false} value={draft.amount} onChange={amount => setDraft({ ...draft, amount })} />
              <label className="text-xs font-medium text-muted-foreground">Paid by
                <select className={inputClass} value={draft.payer} onChange={(e) => setDraft({ ...draft, payer: e.target.value })}>
                  {group.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              <label className="text-xs font-medium text-muted-foreground">Split
                <select className={inputClass} value={draft.mode} onChange={(e) => {
                  const mode = e.target.value as SplitMode;
                  const fill = mode === "equal" || mode === "shares" ? "1" : "";
                  setDraft({ ...draft, mode, split: Object.fromEntries(group.people.map((p) => [p.id, fill])) });
                }}>
                  {(Object.keys(MODES) as SplitMode[]).map((m) => <option key={m} value={m}>{MODES[m]}</option>)}
                </select>
              </label>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-muted-foreground">{draft.mode === "equal" ? "Shared by" : draft.mode === "shares" ? "Shares" : draft.mode === "percent" ? "Percent of the amount" : `Amount each (${group.currency})`}</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {group.people.map((p) => draft.mode === "equal" ? (
                  <label key={p.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" className="accent-[var(--primary)]" checked={draft.split[p.id] === "1"} onChange={(e) => setDraft({ ...draft, split: { ...draft.split, [p.id]: e.target.checked ? "1" : "0" } })} />{p.name}
                  </label>
                ) : (
                  <FinanceNumberField key={p.id} label={p.name} min={0} required={false} value={draft.split[p.id] ?? ""} onChange={amount => setDraft({ ...draft, split: { ...draft.split, [p.id]: amount } })} />
                ))}
              </div>
            </fieldset>
            <div className="flex gap-2">
              <Button type="submit">{draft.id ? "Save changes" : "Add"}</Button>
              <Button type="button" variant="ghost" onClick={() => { setDraft(null); setProblem(""); }}>Cancel</Button>
            </div>
          </form>
        )}
        {problem && !payment && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      </section>

      <section aria-labelledby="se-balances" className={card}>
        <h2 id="se-balances" className="font-semibold">Balances</h2>
        {s.errors.map((m) => <p key={m} role="alert" className="text-sm text-destructive">{m} It is left out until fixed.</p>)}
        <table className="w-full text-sm">
          <caption className="sr-only">Paid, share and balance per person</caption>
          <thead><tr className="text-start text-xs text-muted-foreground"><th className="text-start font-medium">Person</th><th className="text-end font-medium">Paid</th><th className="text-end font-medium">Share</th><th className="text-end font-medium">Balance</th></tr></thead>
          <tbody>
            {s.rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="py-1">{r.name}</td>
                <td className="text-end tabular-nums">{cur(r.paid)}</td>
                <td className="text-end tabular-nums">{cur(r.share)}</td>
                <td className="text-end font-semibold tabular-nums">{r.balance > 0 ? `gets back ${cur(r.balance)}` : r.balance < 0 ? `owes ${cur(-r.balance)}` : "settled"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-sm">Total spent: <span className="font-semibold tabular-nums">{cur(s.total)}</span></p>
        <h3 className="pt-2 font-semibold">Settle up</h3>
        {s.settlements.length === 0 ? <p className="text-sm text-muted-foreground">Nobody owes anything.</p> : (
          <ul aria-label="Settle up" className="space-y-1 text-sm">
            {s.settlements.map((t, i) => <li key={i} className="flex flex-wrap items-center gap-2">{nameOf(t.from)} pays {nameOf(t.to)} <span className="font-semibold tabular-nums">{cur(t.amount)}</span><Button aria-label={`Record payment from ${nameOf(t.from)} to ${nameOf(t.to)}`} onClick={() => setPayment({ from: t.from, to: t.to, amount: inputAmount(t.amount) })}>Record payment</Button></li>)}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">Record money already paid outside this tool. You can enter a partial payment; balances update immediately. This does not transfer money.</p>
        {!payment && group.people.length > 1 && <Button onClick={() => setPayment({ from: group.people[0]!.id, to: group.people[1]!.id, amount: "" })}>Record another payment</Button>}
        {payment && <form aria-label="Record payment" className="space-y-3 rounded-xl border p-3" onSubmit={(e) => { e.preventDefault(); recordPayment(); }}>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-medium">Payment from<select className={inputClass} value={payment.from} onChange={(e) => setPayment({ ...payment, from: e.target.value })}>{group.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label className="text-xs font-medium">Payment to<select className={inputClass} value={payment.to} onChange={(e) => setPayment({ ...payment, to: e.target.value })}>{group.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <FinanceNumberField label={`Payment amount (${group.currency})`} min={0} required={false} value={payment.amount} onChange={amount => setPayment({ ...payment, amount })} />
          </div>
          <div className="flex flex-wrap gap-2"><Button type="submit">Save payment record</Button><Button type="button" variant="ghost" onClick={() => { setPayment(null); setProblem(""); }}>Cancel payment</Button></div>
        </form>}
        {group.settlements && group.settlements.length > 0 && <section aria-label="Recorded payments" className="space-y-2">
          <h3 className="font-semibold">Recorded payments</h3>
          <ul className="space-y-1 text-sm">{group.settlements.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-2">{nameOf(p.from)} paid {nameOf(p.to)} {cur(p.amount)}<Button variant="ghost" aria-label={`Delete payment from ${nameOf(p.from)} to ${nameOf(p.to)}`} onClick={() => setGroup({ ...group, settlements: group.settlements!.filter((x) => x.id !== p.id) })}>Delete record</Button></li>)}</ul>
        </section>}
        {payment && problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
        <div className="flex flex-wrap gap-2 pt-2">
          <Button variant="secondary" onClick={() => downloadFile("shared-expenses.csv", toCsv(group, s), "text/csv;charset=utf-8")}>Download CSV</Button>
          <Button variant="secondary" onClick={() => downloadFile("shared-expenses.json", JSON.stringify(group, null, 2), "application/json")}>Save group file</Button>
          <label className="inline-flex cursor-pointer items-center rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted">Open group file
            <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          <Button variant="ghost" onClick={() => { setGroup(START); setDraft(null); setPayment(null); setProblem(""); }}>Start over</Button>
        </div>
      </section>
      <Note>Amounts use integer currency units with {precision} decimal places, so balances add up to zero. Existing group files retain their saved precision. Settle-up suggestions use at most one payment fewer than the number of people who owe or are owed. Nothing is sent anywhere; the group file stays on your device unless you share it.</Note>
    </div>
  );
}
