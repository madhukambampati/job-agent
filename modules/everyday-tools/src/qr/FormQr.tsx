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
  const [v, setV] = useState<Record<string, string>>({}), made = payload(kind, v);
  return <QrGenerator value={made.text} file={`${kind}-qr-code`}>
    {kind === "wifi" && <Field label={tx("Security")}>{p => <select {...p} className={inputClass} value={v.type ?? "WPA"} onChange={e => setV({ ...v, type: e.target.value })}><option value="WPA">WPA / WPA2 / WPA3</option><option value="WEP">WEP</option><option value="nopass">{tx("No password")}</option></select>}</Field>}
    {FIELDS[kind].filter(([k]) => k !== "pass" || v.type !== "nopass").map(([k, label, type]) => <Field key={k} label={tx(label)}>{p => <input {...p} type={type ?? "text"} maxLength={200} dir="auto" spellCheck={false} autoComplete="off" className={inputClass} value={v[k] ?? ""} onChange={e => setV({ ...v, [k]: e.target.value })} />}</Field>)}
    {kind === "wifi" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={!!v.hidden} onChange={e => setV({ ...v, hidden: e.target.checked ? "1" : "" })} />{tx("Hidden network")}</label>}
    {made.error && <p role="alert" className="text-sm font-medium text-destructive">{tx(made.error)}</p>}
  </QrGenerator>;
}
