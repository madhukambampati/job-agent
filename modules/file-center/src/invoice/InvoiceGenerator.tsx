import { beginToolOperation } from "@platform/core";
import { useToolText } from "@platform/ui";
import { displayInvoiceNumber } from "./numbers";
import { LocaleNumberField } from "@platform/ui/locale-number";
import { invoiceHtml } from "./html";
import { KINDS, type PaperKind } from "./kinds";
import { NOTICE } from "../notice";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type Ref } from "react";
import { Button, downloadFile, Field, inputClass, OutputFile, printElement, readTextFile, requestOfflineStartup, SendTo, useRememberedDraft } from "@platform/ui";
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
const dayAfter = (days: number | null) => { if (days === null) return ""; const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** `defaultCurrency` (from the user's country preference) applies when no business details are remembered. */
export default function InvoiceGenerator({ defaultCurrency, locale = typeof navigator !== "undefined" ? navigator.language : "en", kind: paper }: { defaultCurrency?: string; locale?: string; kind?: keyof typeof KINDS } = {}) {
  const translate = useToolText(), kind: PaperKind | undefined = paper && KINDS[paper];
  const tx = useCallback((s: string, vars?: Record<string, string | number>) => translate(kind?.words[s] ?? s, vars), [translate, kind]);
  const { value: profile, setValue: setProfile, remember, setRemember, warning } =
    useRememberedDraft<BusinessProfile | null>("invoice.business", null, "invoice.remember");
  const [inv, setInv] = useState<Invoice>(() => {
    const base = { ...emptyInvoice(), title: tx("Invoice"), taxLabel: tx("Tax"), ...(defaultCurrency ? { currency: defaultCurrency } : {}) };
    if (kind) {
      const own = { title: tx("Invoice"), number: kind.number, dueDate: dayAfter(kind.days) };
      return profile ? { ...base, seller: profile.seller, logo: profile.logo, currency: profile.currency, taxLabel: profile.taxLabel, terms: profile.terms, ...own } : { ...base, ...own };
    }
    return profile ? { ...base, seller: profile.seller, logo: profile.logo, currency: profile.currency, title: profile.title, taxLabel: profile.taxLabel, terms: profile.terms, number: profile.nextNumber } : base;
  });
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [currencySearch, setCurrencySearch] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfResult, setPdfResult] = useState<{ blob: Blob; pages: number; name: string; selectable: boolean } | null>(null);
  const [htmlResult, setHtmlResult] = useState<File | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const openInput = useRef<HTMLInputElement>(null);
  const totals = useMemo(() => computeTotals(inv), [inv]);
  const currencies = useMemo(() => currencyOptions(locale), [locale]);
  const common = ["USD", "INR", "EUR", "GBP", "CAD", "AUD", "JPY", "AED", "SAR"];
  const matches = currencies.filter(c => c.code === inv.currency || c.label.toLocaleLowerCase(locale).includes(currencySearch.trim().toLocaleLowerCase(locale)));
  const hasErrors = Object.keys(totals.errors).length > 0;
  const fieldError = (message?: string) => message ? /^".*" is not a number$/s.test(message) ? tx("Enter a valid number.") : tx(message) : undefined;

  const profileOf = (i: Invoice): BusinessProfile => ({ seller: i.seller, logo: i.logo, currency: i.currency, taxLabel: i.taxLabel, terms: i.terms, ...(kind ? { title: profile?.title ?? translate("Invoice"), nextNumber: profile?.nextNumber ?? "INV-0001" } : { title: i.title, nextNumber: i.number }) });

  // Keep the remembered business profile in step with the form while "remember" is on.
  useEffect(() => {
    if (!remember) return;
    setProfile(profileOf(inv));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the remembered fields matter
  }, [remember, inv.seller, inv.logo, inv.currency, inv.title, inv.taxLabel, inv.terms, inv.number, setProfile]);

  const set = <K extends keyof Invoice>(key: K, value: Invoice[K]) => setInv((p) => ({ ...p, [key]: value }));
  const setParty = (who: "seller" | "client", key: keyof Party, value: string) => setInv((p) => ({ ...p, [who]: { ...p[who], [key]: value } }));
  const setItem = (id: string, key: keyof LineItem, value: string) => setInv((p) => ({ ...p, items: p.items.map((it) => (it.id === id ? { ...it, [key]: value } : it)) }));
  // A success timer must never dismiss the next validation message.
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), message.error ? 8000 : 3500);
    return () => clearTimeout(timer);
  }, [message]);
  const say = (text: string, error = false) => setMessage({ text, error });
  const fileBase = (inv.number || "invoice").replace(/[^\p{L}\p{N}._-]+/gu, "-");
  async function downloadPdf(selectable = !kind) {
    if (hasErrors) return say(tx("Fix the highlighted fields first."), true);
    // Prepare offline use while the PDF is being generated. A cold registration
    // left until after export can be interrupted when opening the saved file.
    const operation = beginToolOperation();
    requestOfflineStartup();
    setPdfBusy(true); setPdfResult(null); setMessage({ text: tx("Preparing your PDF on this device…") });
    try {
      const { invoicePdf } = await import("./pdf");
      const r = await invoicePdf(inv, totals, locale, page => setMessage({ text: tx("Prepared {pages} PDF pages…", { pages: page }) }), tx, kind && tx(NOTICE), selectable);
      const name = `${fileBase.slice(0, 120)}${selectable || kind ? "" : "-picture"}.pdf`;
      setPdfResult({ ...r, name, selectable }); downloadFile(name, r.blob, r.blob.type, operation.download);
      if (r.pages > 0 && r.blob.size) operation.success();
      else operation.failure();
      setMessage({ text: tx("PDF ready: {pages} pages. Review the saved file before sending it.", { pages: r.pages }) });
    } catch (e) {
      operation.failure();
      setMessage({ text: e instanceof Error ? e.message : tx("The PDF could not be created. Try Print / Save as PDF."), error: true });
    }
    setPdfBusy(false);
  }

  async function onLogo(file: File) {
    if (file.size > MAX_LOGO_BYTES) return say(tx("Choose a logo of 1 MB or less."), true);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = detectImage(bytes);
    if (!kind) return say(tx("The logo must be a PNG, JPEG or WebP image."), true);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    set("logo", `data:image/${kind};base64,${btoa(bin)}`);
  }

  function newInvoice() {
    if (!window.confirm(tx("Start a new invoice? Your business details stay; client, items and notes are cleared."))) return;
    const base = emptyInvoice();
    setInv((p) => ({ ...base, seller: p.seller, logo: p.logo, currency: p.currency, title: p.title, taxLabel: p.taxLabel, terms: p.terms, number: nextInvoiceNumber(p.number), ...(kind ? { dueDate: dayAfter(kind.days) } : {}) }));
  }

  const partyFields = (who: "seller" | "client") => (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={who === "seller" ? tx("Business or your name") : tx("Client name")} className="sm:col-span-2">
        {(p) => <input {...p} value={inv[who].name} onChange={(e) => setParty(who, "name", e.target.value)} className={inputClass} autoComplete={who === "seller" ? "organization" : "off"} />}
      </Field>
      <Field label={tx("Address")} className="sm:col-span-2">
        {(p) => <textarea {...p} rows={2} value={inv[who].address} onChange={(e) => setParty(who, "address", e.target.value)} className={inputClass} />}
      </Field>
      <Field label={tx("Email")}>{(p) => <input {...p} type="email" value={inv[who].email} onChange={(e) => setParty(who, "email", e.target.value)} className={inputClass} />}</Field>
      <Field label={tx("Phone")}>{(p) => <input {...p} type="tel" value={inv[who].phone} onChange={(e) => setParty(who, "phone", e.target.value)} className={inputClass} />}</Field>
      <Field label={tx("Tax or registration number (optional)")} className="sm:col-span-2">
        {(p) => <input {...p} value={inv[who].taxId} onChange={(e) => setParty(who, "taxId", e.target.value)} className={inputClass} placeholder={tx("e.g. GSTIN, VAT number, ABN, EIN")} />}
      </Field>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3" aria-label={tx("Invoice mode")}>
        <Button variant={!advanced ? "primary" : "secondary"} aria-pressed={!advanced} onClick={() => setAdvanced(false)}>{tx("Quick Invoice")}</Button>
        <Button variant={advanced ? "primary" : "secondary"} aria-pressed={advanced} onClick={() => setAdvanced(true)}>{tx("Advanced Invoice")}</Button>
        <p className="text-sm text-muted-foreground">{tx("Start with your business, client and items. Advanced options add discounts, shipping, payment details and terms.")}</p>
      </div>
      <div className="no-print flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={pdfBusy} onClick={() => void downloadPdf()}>{pdfBusy ? tx("Preparing PDF…") : tx("Download PDF")}</Button>
        {!kind && <Button disabled={pdfBusy} onClick={() => void downloadPdf(false)}>{tx("Download picture PDF")}</Button>}
        <Button onClick={() => {
          if (hasErrors) return say(tx("Fix the highlighted fields first."), true);
          printElement(sheet.current);
        }}>{tx("Print / Save as PDF")}</Button>
        <Button onClick={() => {
          if (hasErrors) return say(tx("Fix the highlighted fields first."), true);
          if (sheet.current) {
            const file = new File([invoiceHtml(sheet.current, `${inv.title} ${inv.number}`, locale, { items: tx("Items"), scroll: tx("Scroll sideways to view all invoice columns.") })], `${fileBase}.html`, { type: "text/html;charset=utf-8" });
            setHtmlResult(file); downloadFile(file.name, file);
          }
        }}>{tx("Download HTML (selectable text)")}</Button>
        <Button onClick={() => downloadFile(`${fileBase}.json`, JSON.stringify(inv, null, 2), "application/json")}>{tx("Save invoice file")}</Button>
        <input ref={openInput} type="file" accept=".json,application/json" className="hidden" onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            const next = parseInvoiceJson(await readTextFile(f, 5 * 1024 * 1024));
            requestOfflineStartup();
            setInv(next);
            say(tx("Opened {name}", { name: f.name }));
          } catch (err) {
            say(err instanceof InvoiceInputError ? tx(err.message) : err instanceof Error ? err.message : tx("Could not open this file."), true);
          }
        }} />
        <Button onClick={() => openInput.current?.click()}>{tx("Open invoice file")}</Button>
        <Button onClick={() => downloadFile(`${fileBase}-items.csv`, itemsCsv(inv, totals), "text/csv;charset=utf-8")}>{tx("Export items (CSV)")}</Button>
        <Button onClick={newInvoice}>{tx("New invoice")}</Button>
        <Button className="lg:hidden" onClick={() => setShowPreview((v) => !v)} aria-expanded={showPreview}>{showPreview ? tx("Hide preview") : tx("Show preview")}</Button>
        <span role={message?.error ? "alert" : "status"} aria-live={message?.error ? "assertive" : "polite"} className={`text-sm ${message?.error ? "font-medium text-destructive" : "text-muted-foreground"}`}>{message?.text}</span>
      </div>
      <p className="text-xs text-muted-foreground">{kind ? tx("Direct PDF downloads use picture pages without selectable text or document accessibility. Browser-printed PDFs can copy or search Telugu, Hindi and Arabic text incorrectly. Use HTML for selectable Unicode text, and review PDFs before sharing. All exports stay on this device.")
        : tx("Download PDF includes selectable text. Picture PDF keeps only the images. Printed PDFs may copy some scripts incorrectly. For exact Unicode text, use HTML. All exports stay on this device.")}</p>
      {pdfResult && <section aria-label={tx("Downloaded invoice PDF")} className="space-y-3"><OutputFile name={pdfResult.name} blob={pdfResult.blob} note={tx(pdfResult.selectable
        ? (pdfResult.pages === 1 ? "{pages} A4 page · selectable PDF · last exported version" : "{pages} A4 pages · selectable PDF · last exported version")
        : (pdfResult.pages === 1 ? "{pages} A4 page · picture PDF · last exported version" : "{pages} A4 pages · picture PDF · last exported version"), { pages: pdfResult.pages })} /><SendTo files={[new File([pdfResult.blob], pdfResult.name, { type: "application/pdf" })]} from="Invoice Generator" /></section>}
      {htmlResult && <section className="space-y-3"><OutputFile name={htmlResult.name} blob={htmlResult} note={tx("Standalone HTML with selectable Unicode text · no scripts or external resources · last exported version")} /><SendTo files={[htmlResult]} from="Invoice Generator" /></section>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <form className="no-print min-w-0 space-y-4" onSubmit={(e) => e.preventDefault()} aria-label={tx("Invoice details")}>
          <fieldset className="rounded-2xl border bg-card p-4">
            <legend className="px-1 font-semibold">{tx("From")}</legend>
            <div className="mb-3 flex items-center gap-3">
              {inv.logo ? <img src={inv.logo} alt={tx("Your logo")} className="h-12 max-w-32 rounded object-contain" /> : <span className="grid h-12 w-20 place-items-center rounded border border-dashed text-xs text-muted-foreground">{tx("No logo")}</span>}
              <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void onLogo(f); }} />
              <Button onClick={() => logoInput.current?.click()}>{inv.logo ? tx("Change logo") : tx("Add logo")}</Button>
              {inv.logo && <Button variant="ghost" onClick={() => set("logo", undefined)}>{tx("Remove")}</Button>}
            </div>
            {partyFields("seller")}
            {warning && <p role="alert">{tx(warning)}</p>}
            <label className="mt-3 flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 accent-[var(--primary)]" checked={remember} onChange={(e) => {
                // Save in the same update as the click, so closing the tab right away keeps the details.
                if (e.target.checked) setProfile(profileOf(inv));
                setRemember(e.target.checked);
              }} />
              <span>{tx("Remember my business details on this device")}<span className="block text-xs text-muted-foreground">{tx("Saves your details, logo, currency, terms and next invoice number in this browser only. Client details and items are never saved. Turning this off deletes the saved copy.")}</span></span>
            </label>
          </fieldset>

          <fieldset className="rounded-2xl border bg-card p-4">
            <legend className="px-1 font-semibold">{tx("Bill to")}</legend>
            {partyFields("client")}
          </fieldset>

          <fieldset className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2">
            <legend className="px-1 font-semibold">{tx("Invoice")}</legend>
            <Field label={tx("Document title")}>{(p) => <input {...p} value={inv.title} onChange={(e) => set("title", e.target.value)} list="invoice-titles" className={inputClass} />}</Field>
            <datalist id="invoice-titles">{["Invoice", "Tax Invoice", "Proforma Invoice", "Quote", "Estimate", "Receipt"].map(title => <option key={title} value={tx(title)} />)}</datalist>
            <Field label={tx("Invoice number")}>{(p) => <input {...p} value={inv.number} onChange={(e) => set("number", e.target.value)} className={inputClass} />}</Field>
            <Field label={tx("Issue date")}>{(p) => <input {...p} type="date" value={inv.issueDate} onChange={(e) => set("issueDate", e.target.value)} className={inputClass} />}</Field>
            {kind?.days !== null && <Field label={tx("Due date")} error={fieldError(totals.errors.dueDate)}>{(p) => <input {...p} type="date" value={inv.dueDate} onChange={(e) => set("dueDate", e.target.value)} className={inputClass} />}</Field>}
            <Field label={tx("Search currencies")} hint={tx("Search by currency code or name. Currency is independent of the interface language.")}>{p => <input {...p} type="search" className={inputClass} value={currencySearch} onChange={e => setCurrencySearch(e.target.value)} placeholder={tx("e.g. INR or euro")} />}</Field>
            <Field label={tx("Currency")} error={fieldError(totals.errors.currency)}>
              {(p) => (
                <select {...p} value={inv.currency} onChange={(e) => set("currency", e.target.value)} className={inputClass}>
                  <optgroup label={tx("Common currencies")}>{matches.filter(c => common.includes(c.code)).sort((a, b) => common.indexOf(a.code) - common.indexOf(b.code)).map(c => <option key={c.code} value={c.code}>{c.label}</option>)}</optgroup>
                  <optgroup label={tx("All other currencies")}>{matches.filter(c => !common.includes(c.code)).map(c => <option key={c.code} value={c.code}>{c.label}</option>)}</optgroup>
                </select>
              )}
            </Field>
            <Field label={tx("Tax label")} hint={tx("Shown on tax lines, e.g. GST, VAT, Sales tax.")}>{(p) => <input {...p} value={inv.taxLabel} onChange={(e) => set("taxLabel", e.target.value)} className={inputClass} />}</Field>
          </fieldset>

          <fieldset className="rounded-2xl border bg-card p-4">
            <legend className="px-1 font-semibold">{tx("Items")}</legend>
            <div className="space-y-3">
              {inv.items.map((it, i) => (
                <div key={it.id} className="grid grid-cols-6 gap-2 rounded-xl border p-3" role="group" aria-label={tx("Item {item}", { item: i + 1 })}>
                  <Field label={tx("Description")} className="col-span-6">{(p) => <input {...p} value={it.description} onChange={(e) => setItem(it.id, "description", e.target.value)} className={inputClass} placeholder={tx("Service or product")} />}</Field>
                  <InvoiceNumberField locale={locale} label={tx("Qty")} error={fieldError(totals.errors[`items.${i}.quantity`])} className="col-span-2 sm:col-span-1" value={it.quantity} onChange={value => setItem(it.id, "quantity", value)} />
                  <InvoiceNumberField locale={locale} label={tx("Unit price")} error={fieldError(totals.errors[`items.${i}.unitPrice`])} className="col-span-4 sm:col-span-2" value={it.unitPrice} onChange={value => setItem(it.id, "unitPrice", value)} />
                  <InvoiceNumberField locale={locale} label={`${inv.taxLabel || tx("Tax")} %`} error={fieldError(totals.errors[`items.${i}.taxRate`])} className="col-span-2 sm:col-span-1" value={it.taxRate} onChange={value => setItem(it.id, "taxRate", value)} />
                  <div className="col-span-4 flex items-end justify-between gap-2 sm:col-span-2">
                    <span className="pb-2 text-sm font-semibold tabular-nums" aria-label={tx("Item {item} amount", { item: i + 1 })}>{totals.lines[i] && !hasErrors ? formatMoney(totals.lines[i].net, inv.currency, locale) : "—"}</span>
                    <Button variant="ghost" aria-label={tx("Remove item {item}", { item: i + 1 })} disabled={inv.items.length === 1} onClick={() => set("items", inv.items.filter((x) => x.id !== it.id))}>{tx("Remove")}</Button>
                  </div>
                </div>
              ))}
            </div>
            <Button className="mt-3" disabled={inv.items.length >= MAX_ITEMS} onClick={() => set("items", [...inv.items, { id: newItemId(), description: "", quantity: "1", unitPrice: "", taxRate: inv.items.at(-1)?.taxRate ?? "0" }])}>{tx("+ Add item")}</Button>
          </fieldset>

          {!advanced && (totals.discount > 0n || totals.shipping > 0n || totals.paid > 0n || inv.notes || inv.terms) && <p className="text-sm font-medium">{tx("Advanced values are included in this invoice. Open Advanced Invoice to review them; switching modes never clears your data.")}</p>}
          <details className="space-y-3 rounded-xl border p-3" open={advanced} onToggle={e => setAdvanced(e.currentTarget.open)}>
          <summary className="cursor-pointer text-sm font-semibold">{tx("Advanced invoice options")}</summary>
          <fieldset className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-2">
            <legend className="px-1 font-semibold">{tx("Adjustments")}</legend>
            <div className="flex items-end gap-2">
                  <InvoiceNumberField locale={locale} label={tx("Discount")} error={fieldError(totals.errors.discount)} value={inv.discount.value} onChange={value => set("discount", { ...inv.discount, value })} className="min-w-0 flex-1" />
                  <select aria-label={tx("Discount type")} value={inv.discount.type} onChange={(e) => set("discount", { ...inv.discount, type: e.target.value === "amount" ? "amount" : "percent" })} className={`${inputClass} w-28`}>
                    <option value="percent">%</option><option value="amount">{inv.currency}</option>
                  </select>
            </div>
            <InvoiceNumberField locale={locale} label={tx("Shipping (not taxed)")} error={fieldError(totals.errors.shipping)} value={inv.shipping} onChange={value => set("shipping", value)} />
            <InvoiceNumberField locale={locale} label={tx("Amount already paid")} error={fieldError(totals.errors.amountPaid)} value={inv.amountPaid} onChange={value => set("amountPaid", value)} />
          </fieldset>
          <fieldset className="grid gap-3 rounded-2xl border bg-card p-4">
            <legend className="px-1 font-semibold">{tx("Notes and terms")}</legend>
            <Field label={tx("Notes")}>{(p) => <textarea {...p} rows={2} value={inv.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} placeholder={tx("Thank you for your business.")} />}</Field>
            <Field label={tx("Payment terms and details")}>{(p) => <textarea {...p} rows={3} value={inv.terms} onChange={(e) => set("terms", e.target.value)} className={inputClass} placeholder={tx("e.g. Payment due within 30 days. Bank transfer to …")} />}</Field>
          </fieldset>
          </details>
        </form>

        <div className={`min-w-0 lg:sticky lg:top-20 print:static print:block ${showPreview ? "" : "hidden lg:block"}`}>
          <p className="no-print mb-2 text-xs text-muted-foreground">{tx("Preview. This is exactly what prints.")}</p>
          <div tabIndex={0} role="region" aria-label={tx("Invoice preview")} className="overflow-x-auto rounded-2xl border shadow-sm focus-visible:outline-2 focus-visible:outline-primary print:overflow-visible print:border-0 print:shadow-none">
            <InvoiceSheet tx={tx} notice={kind && tx(NOTICE)} ref={sheet} inv={inv} totals={totals} locale={locale} />
          </div>
        </div>
      </div>
    </div>
  );
}

function InvoiceNumberField({ locale, value, onChange, label, error, className }: { locale: string; value: string; onChange: (v: string) => void; label: string; error?: string; className?: string }) {
  return <LocaleNumberField locale={locale} label={label} error={error} value={value} onChange={onChange} className={className} formatValue={displayInvoiceNumber} />;
}

function multiline(s: string) {
  return s.split("\n").map((line, i) => <span key={i} className="block">{line || " "}</span>);
}

function PartyBlock({ label, party }: { label: string; party: Party }) {
  const tx = useToolText();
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
          {party.taxId && <p className="text-neutral-700">{tx("Tax ID: {id}", { id: party.taxId })}</p>}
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

function InvoiceSheet({ inv, totals, locale, notice, ref, tx }: { tx: ReturnType<typeof useToolText>; notice?: string; inv: Invoice; totals: Totals; locale: string; ref: Ref<HTMLDivElement> }) {
  const money = (m: bigint) => formatMoney(m, inv.currency, locale);
  const ok = Object.keys(totals.errors).length === 0;
  const label = inv.taxLabel || tx("Tax");
  return (
    <div ref={ref} className="invoice-sheet min-w-[560px] bg-white p-8 text-neutral-900 print:min-w-0"
      data-print-error={ok ? undefined : tx("Fix the highlighted fields first.")}>
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          {inv.logo && <img src={inv.logo} alt="" className="mb-3 max-h-16 max-w-48 object-contain" />}
          <PartyBlock label={tx("From")} party={inv.seller} />
        </div>
        <div className="text-end">
          <p className="text-3xl font-bold tracking-tight">{inv.title || tx("Invoice")}</p>
          <dl className="mt-2 grid grid-cols-[auto_auto] justify-end gap-x-3 text-sm">
            <dt className="text-neutral-500">{tx("Number")}</dt><dd className="font-medium">{inv.number || "—"}</dd>
            <dt className="text-neutral-500">{tx("Issued")}</dt><dd>{fmtDate(inv.issueDate, locale)}</dd>
            {inv.dueDate && <><dt className="text-neutral-500">{tx("Due")}</dt><dd>{fmtDate(inv.dueDate, locale)}</dd></>}
          </dl>
        </div>
      </div>
      <div className="mt-6"><PartyBlock label={tx("Bill to")} party={inv.client} /></div>

      <table className="mt-6 w-full text-sm">
        <thead>
          <tr className="border-b-2 border-neutral-800 text-start text-xs uppercase tracking-wider text-neutral-500">
            <th className="py-2 pe-2 font-semibold">{tx("Description")}</th>
            <th className="py-2 px-2 text-end font-semibold">{tx("Qty")}</th>
            <th className="py-2 px-2 text-end font-semibold">{tx("Unit price")}</th>
            <th className="py-2 px-2 text-end font-semibold">{label}</th>
            <th className="py-2 ps-2 text-end font-semibold">{tx("Amount")}</th>
          </tr>
        </thead>
        <tbody>
          {inv.items.map((it, i) => (
            <tr key={it.id} className="border-b border-neutral-200 align-top">
              <td className="py-2 pe-2">{it.description || <span className="text-neutral-500">{tx("Item {item}", { item: i + 1 })}</span>}</td>
              <td className="py-2 px-2 text-end tabular-nums"><bdi dir="ltr">{displayInvoiceNumber(it.quantity, locale)}</bdi></td>
              <td className="py-2 px-2 text-end tabular-nums"><bdi dir="ltr">{displayInvoiceNumber(it.unitPrice, locale)}</bdi></td>
              <td className="py-2 px-2 text-end tabular-nums"><bdi dir="ltr">{it.taxRate ? `${displayInvoiceNumber(it.taxRate, locale)}%` : ""}</bdi></td>
              <td className="py-2 ps-2 text-end tabular-nums">{ok && totals.lines[i] ? money(totals.lines[i].net) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 flex justify-end">
        {ok ? (
          <dl className="grid w-72 grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm tabular-nums">
            <dt className="text-neutral-600">{tx("Subtotal")}</dt><dd className="text-end">{money(totals.subtotal)}</dd>
            {totals.discount > 0n && <><dt className="text-neutral-600">{tx("Discount")}{inv.discount.type === "percent" ? ` (${displayInvoiceNumber(inv.discount.value, locale)}%)` : ""}</dt><dd className="text-end">−{money(totals.discount)}</dd></>}
            {totals.taxes.filter((t) => t.tax !== 0n).map((t) => (
              <Fragment key={t.rate}><dt className="text-neutral-600">{tx("{label} {rate}% on {amount}", { label, rate: displayInvoiceNumber(t.rate, locale), amount: money(t.taxable) })}</dt><dd className="text-end">{money(t.tax)}</dd></Fragment>
            ))}
            {totals.shipping > 0n && <><dt className="text-neutral-600">{tx("Shipping")}</dt><dd className="text-end">{money(totals.shipping)}</dd></>}
            <dt className="mt-1 border-t border-neutral-800 pt-1 font-bold">{tx("Total")}</dt><dd className="mt-1 border-t border-neutral-800 pt-1 text-end font-bold">{money(totals.total)}</dd>
            {totals.paid > 0n && <><dt className="text-neutral-600">{tx("Paid")}</dt><dd className="text-end">−{money(totals.paid)}</dd>
              <dt className="font-bold">{tx("Balance due")}</dt><dd className="text-end font-bold">{money(totals.balanceDue)}</dd></>}
          </dl>
        ) : (
          <p className="text-sm text-red-700">{tx("Totals will appear when the highlighted fields are fixed.")}</p>
        )}
      </div>

      {(inv.notes || inv.terms) && (
        <div className="mt-8 space-y-3 text-sm">
          {inv.notes && <div><p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{tx("Notes")}</p><div className="text-neutral-700">{multiline(inv.notes)}</div></div>}
          {inv.terms && <div><p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{tx("Terms")}</p><div className="text-neutral-700">{multiline(inv.terms)}</div></div>}
        </div>
      )}
      {notice && <p className="mt-8 border-t pt-2 text-xs text-neutral-600">{notice}</p>}
    </div>
  );
}

