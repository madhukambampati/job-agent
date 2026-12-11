import { Fragment, useEffect, useMemo, useRef, useState, type Ref } from "react";
import { Button, downloadFile, Field, inputClass, printElement, readTextFile, useOptInStorage, usePreference } from "@platform/ui";
import {
  computeTotals, detectImage, emptyInvoice, formatMoney, InvoiceInputError, itemsCsv, MAX_LOGO_BYTES, newItemId, nextInvoiceNumber,
  parseInvoiceJson, type Invoice, type LineItem, type Party, type Totals,
} from "./engine";

const FALLBACK_CURRENCIES = ["AED", "AUD", "BDT", "BRL", "CAD", "CHF", "CNY", "EUR", "GBP", "HKD", "IDR", "INR", "JPY", "KES", "KRW", "KWD", "LKR", "MXN", "MYR", "NGN", "NPR", "NZD", "PHP", "PKR", "SAR", "SEK", "SGD", "THB", "TRY", "USD", "VND", "ZAR"];

function currencyOptions(locale: string): { code: string; label: string }[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (k: string) => string[] };
  const codes = intl.supportedValuesOf?.("currency") ?? FALLBACK_CURRENCIES;
  let names: Intl.DisplayNames | null = null;
  try { names = new Intl.DisplayNames([locale], { type: "currency" }); } catch { /* old browser */ }
  return codes.map((code) => ({ code, label: `${code} · ${names?.of(code) ?? code}` }));
}

interface BusinessProfile {
  seller: Party;
  logo?: string;
  currency: string;
  title: string;
  taxLabel: string;
  terms: string;
  nextNumber: string;
}

const MAX_ITEMS = 500;

/** `defaultCurrency` (from the user's country preference) applies when no business details are remembered. */
export default function InvoiceGenerator({ defaultCurrency }: { defaultCurrency?: string } = {}) {
  const locale = typeof navigator !== "undefined" ? navigator.language : "en";
  const [remember, setRemember] = usePreference<"on" | "off">("invoice.remember", "off", ["on", "off"]);
  const [profile, setProfile] = useOptInStorage<BusinessProfile | null>("invoice.business", null, remember === "on");
  const [inv, setInv] = useState<Invoice>(() => {
    const base = { ...emptyInvoice(), ...(defaultCurrency ? { currency: defaultCurrency } : {}) };
    return profile ? { ...base, seller: profile.seller, logo: profile.logo, currency: profile.currency, title: profile.title, taxLabel: profile.taxLabel, terms: profile.terms, number: profile.nextNumber } : base;
  });
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const openInput = useRef<HTMLInputElement>(null);
  const totals = useMemo(() => computeTotals(inv), [inv]);
  const currencies = useMemo(() => currencyOptions(locale), [locale]);
  const hasErrors = Object.keys(totals.errors).length > 0;

  const profileOf = (i: Invoice): BusinessProfile => ({ seller: i.seller, logo: i.logo, currency: i.currency, title: i.title, taxLabel: i.taxLabel, terms: i.terms, nextNumber: i.number });

  // Keep the remembered business profile in step with the form while "remember" is on.
  useEffect(() => {
    if (remember !== "on") return;
    setProfile(profileOf(inv));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the remembered fields matter
  }, [remember, inv.seller, inv.logo, inv.currency, inv.title, inv.taxLabel, inv.terms, inv.number, setProfile]);

  const set = <K extends keyof Invoice>(key: K, value: Invoice[K]) => setInv((p) => ({ ...p, [key]: value }));
  const setParty = (who: "seller" | "client", key: keyof Party, value: string) => setInv((p) => ({ ...p, [who]: { ...p[who], [key]: value } }));
  const setItem = (id: string, key: keyof LineItem, value: string) => setInv((p) => ({ ...p, items: p.items.map((it) => (it.id === id ? { ...it, [key]: value } : it)) }));
  const say = (text: string, error = false) => { setMessage({ text, error }); setTimeout(() => setMessage(null), 3500); };
  const fileBase = (inv.number || "invoice").replace(/[^\p{L}\p{N}._-]+/gu, "-");

  async function onLogo(file: File) {
    if (file.size > MAX_LOGO_BYTES) return say("Choose a logo of 1 MB or less.", true);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = detectImage(bytes);
    if (!kind) return say("The logo must be a PNG, JPEG or WebP image.", true);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    set("logo", `data:image/${kind};base64,${btoa(bin)}`);
  }

  function newInvoice() {
    if (!window.confirm("Start a new invoice? Your business details stay; client, items and notes are cleared.")) return;
    const base = emptyInvoice();
    setInv((p) => ({ ...base, seller: p.seller, logo: p.logo, currency: p.currency, title: p.title, taxLabel: p.taxLabel, terms: p.terms, number: nextInvoiceNumber(p.number) }));
  }

  const partyFields = (who: "seller" | "client") => (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={who === "seller" ? "Business or your name" : "Client name"} className="sm:col-span-2">
        {(p) => <input {...p} value={inv[who].name} onChange={(e) => setParty(who, "name", e.target.value)} className={inputClass} autoComplete={who === "seller" ? "organization" : "off"} />}
      </Field>
      <Field label="Address" className="sm:col-span-2">
        {(p) => <textarea {...p} rows={2} value={inv[who].address} onChange={(e) => setParty(who, "address", e.target.value)} className={inputClass} />}
      </Field>
      <Field label="Email">{(p) => <input {...p} type="email" value={inv[who].email} onChange={(e) => setParty(who, "email", e.target.value)} className={inputClass} />}</Field>
      <Field label="Phone">{(p) => <input {...p} type="tel" value={inv[who].phone} onChange={(e) => setParty(who, "phone", e.target.value)} className={inputClass} />}</Field>
      <Field label="Tax or registration number (optional)" className="sm:col-span-2">
        {(p) => <input {...p} value={inv[who].taxId} onChange={(e) => setParty(who, "taxId", e.target.value)} className={inputClass} placeholder="e.g. GSTIN, VAT number, ABN, EIN" />}
      </Field>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={() => {
          if (hasErrors) return say("Fix the highlighted fields first.", true);
          printElement(sheet.current);
        }}>Print / Save as PDF</Button>
        <Button onClick={() => downloadFile(`${fileBase}.json`, JSON.stringify(inv, null, 2), "application/json")}>Save invoice file</Button>
        <input ref={openInput} type="file" accept=".json,application/json" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            setInv(parseInvoiceJson(await readTextFile(f, 5 * 1024 * 1024)));
            say(`Opened ${f.name}`);
          } catch (err) {
            say(err instanceof InvoiceInputError || err instanceof Error ? err.message : "Could not open this file.", true);
          }
        }} />
        <Button onClick={() => openInput.current?.click()}>Open invoice file</Button>
        <Button onClick={() => downloadFile(`${fileBase}-items.csv`, itemsCsv(inv, totals), "text/csv;charset=utf-8")}>Export items (CSV)</Button>
        <Button onClick={newInvoice}>New invoice</Button>
        <Button className="lg:hidden" onClick={() => setShowPreview((v) => !v)} aria-expanded={showPreview}>{showPreview ? "Hide preview" : "Show preview"}</Button>
        <span role="status" aria-live="polite" className={`text-sm ${message?.error ? "font-medium text-destructive" : "text-muted-foreground"}`}>{message?.text}</span>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <form className="no-print min-w-0 space-y-4" onSubmit={(e) => e.preventDefault()} aria-label="Invoice details">
          <fieldset className="rounded-2xl border bg-card p-4">
            <legend className="px-1 font-semibold">From</legend>
            <div className="mb-3 flex items-center gap-3">
              {inv.logo ? <img src={inv.logo} alt="Your logo" className="h-12 max-w-32 rounded object-contain" /> : <span className="grid h-12 w-20 place-items-center rounded border border-dashed text-xs text-muted-foreground">No logo</span>}
              <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void onLogo(f); }} />
              <Button onClick={() => logoInput.current?.click()}>{inv.logo ? "Change logo" : "Add logo"}</Button>
              {inv.logo && <Button variant="ghost" onClick={() => set("logo", undefined)}>Remove</Button>}
            </div>
            {partyFields("seller")}
            <label className="mt-3 flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 accent-[var(--primary)]" checked={remember === "on"} onChange={(e) => {
                // Save in the same update as the click, so closing the tab right away keeps the details.
                if (e.target.checked) setProfile(profileOf(inv));
                setRemember(e.target.checked ? "on" : "off");
              }} />
              <span>Remember my business details on this device<span className="block text-xs text-muted-foreground">Saves your details, logo, currency, terms and next invoice number in this browser only. Client details and items are never saved. Turning this off deletes the saved copy.</span></span>
            </label>
          </fieldset>

          <fieldset className="rounded-2xl border bg-card p-4">
            <legend className="px-1 font-semibold">Bill to</legend>
            {partyFields("client")}
          </fieldset>

          <fieldset className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2">
            <legend className="px-1 font-semibold">Invoice</legend>
            <Field label="Document title">{(p) => <input {...p} value={inv.title} onChange={(e) => set("title", e.target.value)} list="invoice-titles" className={inputClass} />}</Field>
            <datalist id="invoice-titles"><option value="Invoice" /><option value="Tax Invoice" /><option value="Proforma Invoice" /><option value="Quote" /><option value="Estimate" /><option value="Receipt" /></datalist>
            <Field label="Invoice number">{(p) => <input {...p} value={inv.number} onChange={(e) => set("number", e.target.value)} className={inputClass} />}</Field>
            <Field label="Issue date">{(p) => <input {...p} type="date" value={inv.issueDate} onChange={(e) => set("issueDate", e.target.value)} className={inputClass} />}</Field>
            <Field label="Due date" error={totals.errors.dueDate}>{(p) => <input {...p} type="date" value={inv.dueDate} onChange={(e) => set("dueDate", e.target.value)} className={inputClass} />}</Field>
            <Field label="Currency" error={totals.errors.currency}>
              {(p) => (
                <select {...p} value={inv.currency} onChange={(e) => set("currency", e.target.value)} className={inputClass}>
                  {currencies.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                </select>
              )}
            </Field>
            <Field label="Tax label" hint="Shown on tax lines, e.g. GST, VAT, Sales tax.">{(p) => <input {...p} value={inv.taxLabel} onChange={(e) => set("taxLabel", e.target.value)} className={inputClass} />}</Field>
          </fieldset>

          <fieldset className="rounded-2xl border bg-card p-4">
            <legend className="px-1 font-semibold">Items</legend>
            <div className="space-y-3">
              {inv.items.map((it, i) => (
                <div key={it.id} className="grid grid-cols-6 gap-2 rounded-xl border p-3" role="group" aria-label={`Item ${i + 1}`}>
                  <Field label="Description" className="col-span-6">{(p) => <input {...p} value={it.description} onChange={(e) => setItem(it.id, "description", e.target.value)} className={inputClass} placeholder="Service or product" />}</Field>
                  <Field label="Qty" error={totals.errors[`items.${i}.quantity`]} className="col-span-2 sm:col-span-1">{(p) => <input {...p} inputMode="decimal" value={it.quantity} onChange={(e) => setItem(it.id, "quantity", e.target.value)} className={inputClass} />}</Field>
                  <Field label="Unit price" error={totals.errors[`items.${i}.unitPrice`]} className="col-span-4 sm:col-span-2">{(p) => <input {...p} inputMode="decimal" value={it.unitPrice} onChange={(e) => setItem(it.id, "unitPrice", e.target.value)} className={inputClass} placeholder="0.00" />}</Field>
                  <Field label={`${inv.taxLabel || "Tax"} %`} error={totals.errors[`items.${i}.taxRate`]} className="col-span-2 sm:col-span-1">{(p) => <input {...p} inputMode="decimal" value={it.taxRate} onChange={(e) => setItem(it.id, "taxRate", e.target.value)} className={inputClass} />}</Field>
                  <div className="col-span-4 flex items-end justify-between gap-2 sm:col-span-2">
                    <span className="pb-2 text-sm font-semibold tabular-nums" aria-label={`Item ${i + 1} amount`}>{totals.lines[i] && !hasErrors ? formatMoney(totals.lines[i].net, inv.currency, locale) : "—"}</span>
                    <Button variant="ghost" aria-label={`Remove item ${i + 1}`} disabled={inv.items.length === 1} onClick={() => set("items", inv.items.filter((x) => x.id !== it.id))}>Remove</Button>
                  </div>
                </div>
              ))}
            </div>
            <Button className="mt-3" disabled={inv.items.length >= MAX_ITEMS} onClick={() => set("items", [...inv.items, { id: newItemId(), description: "", quantity: "1", unitPrice: "", taxRate: inv.items.at(-1)?.taxRate ?? "0" }])}>+ Add item</Button>
          </fieldset>

          <fieldset className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2">
            <legend className="px-1 font-semibold">Adjustments</legend>
            <Field label="Discount" error={totals.errors.discount}>
              {(p) => (
                <div className="flex gap-2">
                  <input {...p} inputMode="decimal" value={inv.discount.value} onChange={(e) => set("discount", { ...inv.discount, value: e.target.value })} className={inputClass} placeholder="0" />
                  <select aria-label="Discount type" value={inv.discount.type} onChange={(e) => set("discount", { ...inv.discount, type: e.target.value === "amount" ? "amount" : "percent" })} className={`${inputClass} w-28`}>
                    <option value="percent">%</option><option value="amount">{inv.currency}</option>
                  </select>
                </div>
              )}
            </Field>
            <Field label="Shipping (not taxed)" error={totals.errors.shipping}>{(p) => <input {...p} inputMode="decimal" value={inv.shipping} onChange={(e) => set("shipping", e.target.value)} className={inputClass} placeholder="0.00" />}</Field>
            <Field label="Amount already paid" error={totals.errors.amountPaid}>{(p) => <input {...p} inputMode="decimal" value={inv.amountPaid} onChange={(e) => set("amountPaid", e.target.value)} className={inputClass} placeholder="0.00" />}</Field>
          </fieldset>

          <fieldset className="grid gap-3 rounded-2xl border bg-card p-4">
            <legend className="px-1 font-semibold">Notes and terms</legend>
            <Field label="Notes">{(p) => <textarea {...p} rows={2} value={inv.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} placeholder="Thank you for your business." />}</Field>
            <Field label="Payment terms and details">{(p) => <textarea {...p} rows={3} value={inv.terms} onChange={(e) => set("terms", e.target.value)} className={inputClass} placeholder="e.g. Payment due within 30 days. Bank transfer to …" />}</Field>
          </fieldset>
        </form>

        <div className={`min-w-0 lg:sticky lg:top-20 print:static print:block ${showPreview ? "" : "hidden lg:block"}`}>
          <p className="no-print mb-2 text-xs text-muted-foreground">Preview. This is exactly what prints.</p>
          <div tabIndex={0} role="region" aria-label="Invoice preview" className="overflow-x-auto rounded-2xl border shadow-sm focus-visible:outline-2 focus-visible:outline-primary print:overflow-visible print:border-0 print:shadow-none">
            <InvoiceSheet ref={sheet} inv={inv} totals={totals} locale={locale} />
          </div>
        </div>
      </div>
    </div>
  );
}

function multiline(s: string) {
  return s.split("\n").map((line, i) => <span key={i} className="block">{line || " "}</span>);
}

function PartyBlock({ label, party }: { label: string; party: Party }) {
  const empty = !Object.values(party).some((v) => v.trim());
  return (
    <div className="min-w-0 text-sm">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-neutral-500">{label}</p>
      {empty ? <p className="text-neutral-500">—</p> : (
        <>
          {party.name && <p className="font-semibold">{party.name}</p>}
          {party.address && <div className="text-neutral-700">{multiline(party.address)}</div>}
          {party.email && <p className="text-neutral-700">{party.email}</p>}
          {party.phone && <p className="text-neutral-700">{party.phone}</p>}
          {party.taxId && <p className="text-neutral-700">Tax ID: {party.taxId}</p>}
        </>
      )}
    </div>
  );
}

function fmtDate(iso: string, locale: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split("-").map(Number);
  try { return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(y, m - 1, d)); } catch { return iso; }
}

function InvoiceSheet({ inv, totals, locale, ref }: { inv: Invoice; totals: Totals; locale: string; ref: Ref<HTMLDivElement> }) {
  const money = (m: bigint) => formatMoney(m, inv.currency, locale);
  const ok = Object.keys(totals.errors).length === 0;
  const label = inv.taxLabel || "Tax";
  return (
    <div ref={ref} className="invoice-sheet min-w-[560px] bg-white p-8 text-neutral-900 print:min-w-0">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          {inv.logo && <img src={inv.logo} alt="" className="mb-3 max-h-16 max-w-48 object-contain" />}
          <PartyBlock label="From" party={inv.seller} />
        </div>
        <div className="text-end">
          <p className="text-3xl font-bold tracking-tight">{inv.title || "Invoice"}</p>
          <dl className="mt-2 grid grid-cols-[auto_auto] justify-end gap-x-3 text-sm">
            <dt className="text-neutral-500">Number</dt><dd className="font-medium">{inv.number || "—"}</dd>
            <dt className="text-neutral-500">Issued</dt><dd>{fmtDate(inv.issueDate, locale)}</dd>
            <dt className="text-neutral-500">Due</dt><dd>{fmtDate(inv.dueDate, locale)}</dd>
          </dl>
        </div>
      </div>
      <div className="mt-6"><PartyBlock label="Bill to" party={inv.client} /></div>

      <table className="mt-6 w-full text-sm">
        <thead>
          <tr className="border-b-2 border-neutral-800 text-start text-xs uppercase tracking-wider text-neutral-500">
            <th className="py-2 pe-2 font-semibold">Description</th>
            <th className="py-2 px-2 text-end font-semibold">Qty</th>
            <th className="py-2 px-2 text-end font-semibold">Unit price</th>
            <th className="py-2 px-2 text-end font-semibold">{label}</th>
            <th className="py-2 ps-2 text-end font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {inv.items.map((it, i) => (
            <tr key={it.id} className="border-b border-neutral-200 align-top">
              <td className="py-2 pe-2">{it.description || <span className="text-neutral-500">Item {i + 1}</span>}</td>
              <td className="py-2 px-2 text-end tabular-nums">{it.quantity}</td>
              <td className="py-2 px-2 text-end tabular-nums">{it.unitPrice}</td>
              <td className="py-2 px-2 text-end tabular-nums">{it.taxRate ? `${it.taxRate}%` : ""}</td>
              <td className="py-2 ps-2 text-end tabular-nums">{ok && totals.lines[i] ? money(totals.lines[i].net) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 flex justify-end">
        {ok ? (
          <dl className="grid w-72 grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm tabular-nums">
            <dt className="text-neutral-600">Subtotal</dt><dd className="text-end">{money(totals.subtotal)}</dd>
            {totals.discount > 0n && <><dt className="text-neutral-600">Discount{inv.discount.type === "percent" ? ` (${inv.discount.value}%)` : ""}</dt><dd className="text-end">−{money(totals.discount)}</dd></>}
            {totals.taxes.filter((t) => t.tax !== 0n).map((t) => (
              <Fragment key={t.rate}><dt className="text-neutral-600">{label} {t.rate}% on {money(t.taxable)}</dt><dd className="text-end">{money(t.tax)}</dd></Fragment>
            ))}
            {totals.shipping > 0n && <><dt className="text-neutral-600">Shipping</dt><dd className="text-end">{money(totals.shipping)}</dd></>}
            <dt className="mt-1 border-t border-neutral-800 pt-1 font-bold">Total</dt><dd className="mt-1 border-t border-neutral-800 pt-1 text-end font-bold">{money(totals.total)}</dd>
            {totals.paid > 0n && <><dt className="text-neutral-600">Paid</dt><dd className="text-end">−{money(totals.paid)}</dd>
              <dt className="font-bold">Balance due</dt><dd className="text-end font-bold">{money(totals.balanceDue)}</dd></>}
          </dl>
        ) : (
          <p className="text-sm text-red-700">Totals will appear when the highlighted fields are fixed.</p>
        )}
      </div>

      {(inv.notes || inv.terms) && (
        <div className="mt-8 space-y-3 text-sm">
          {inv.notes && <div><p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Notes</p><div className="text-neutral-700">{multiline(inv.notes)}</div></div>}
          {inv.terms && <div><p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Terms</p><div className="text-neutral-700">{multiline(inv.terms)}</div></div>}
        </div>
      )}
    </div>
  );
}

