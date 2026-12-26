import { useState } from "react";
import { Field, inputClass, useToolText } from "@platform/ui";
import { payload, type Kind } from "./payload";
import QrGenerator from "./QrGenerator";

const FIELDS: Record<Kind, [key: string, label: string, type?: string][]> = {
  wifi: [["name", "Network name"], ["pass", "Password"]],
  contact: [["first", "First name"], ["last", "Last name"], ["phone", "Phone number", "tel"], ["email", "Email", "email"], ["org", "Company"], ["title", "Job title"], ["web", "Website", "url"], ["address", "Address"]],
  upi: [["id", "UPI ID"], ["payee", "Name of the person or shop"], ["amount", "Amount (₹), if fixed"], ["note", "Note"]],
};
export default function FormQr({ kind }: { kind: Kind }) {
  const tx = useToolText();
  const [v, setV] = useState<Record<string, string>>({}), [show, setShow] = useState(false), made = payload(kind, v);
  return <QrGenerator value={made.text} file={`${kind}-qr-code`} check={kind === "upi" && <section aria-label={tx("Check who gets the money")} className="space-y-2 rounded-xl border-2 border-primary p-3 text-sm">
    <h3 className="font-semibold">{tx("Check who gets the money")}</h3>
    <dl className="space-y-1">{([["Name", v.payee], ["UPI ID", v.id], ["Amount", v.amount ? `₹${v.amount}` : tx("The payer enters it")]] as const).map(([k, x]) => <div key={k}><dt className="text-muted-foreground">{tx(k)}</dt><dd className="break-all font-semibold" dir="auto">{x?.trim()}</dd></div>)}</dl>
    <p>{tx("Before you share the code, scan it with a payment app. The name the app shows must be the right person or shop.")}</p>
  </section>}>
    {kind === "wifi" && <Field label={tx("Security")}>{p => <select {...p} className={inputClass} value={v.type ?? "WPA"} onChange={e => setV({ ...v, type: e.target.value })}><option value="WPA">WPA / WPA2 / WPA3</option><option value="WEP">WEP</option><option value="nopass">{tx("No password")}</option></select>}</Field>}
    {FIELDS[kind].filter(([k]) => k !== "pass" || v.type !== "nopass").map(([k, label, type]) => <Field key={k} label={tx(label)}>{p => <input {...p} type={k === "pass" && !show ? "password" : type ?? "text"} maxLength={200} dir="auto" spellCheck={false} autoComplete={k === "pass" ? "new-password" : "off"} className={inputClass} value={v[k] ?? ""} onChange={e => setV({ ...v, [k]: e.target.value })} />}</Field>)}
    {kind === "wifi" && v.type !== "nopass" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={show} onChange={e => setShow(e.target.checked)} />{tx("Show password")}</label>}
    {kind === "wifi" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={!!v.hidden} onChange={e => setV({ ...v, hidden: e.target.checked ? "1" : "" })} />{tx("Hidden network")}</label>}
    {made.error && <p role="alert" className="text-sm font-medium text-destructive">{tx(made.error)}</p>}
  </QrGenerator>;
}
