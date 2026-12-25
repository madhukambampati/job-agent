/** The text inside Wi-Fi, contact and UPI payment codes. */
export type Kind = "wifi" | "contact" | "upi";
export type Values = Record<string, string>;
const wifi = (s: string) => s.replace(/([\\;,":])/g, "\\$1"), card = (s: string) => s.trim().replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n");

/** Returns the text, or an error to show once something has been typed. */
export function payload(kind: Kind, v: Values): { text: string; error?: string } {
  const t = (k: string) => (v[k] ?? "").trim();
  if (kind === "wifi") {
    if (!v.name) return { text: "" };
    const type = v.type || "WPA";
    if (type !== "nopass" && (v.pass ?? "").length < (type === "WPA" ? 8 : 5)) return { text: "", error: v.pass ? "This Wi-Fi password is too short." : undefined };
    return { text: `WIFI:T:${type};S:${wifi(v.name)};${type === "nopass" ? "" : `P:${wifi(v.pass!)};`}${v.hidden ? "H:true;" : ""};` };
  }
  if (kind === "contact") {
    if (!t("first") && !t("last")) return { text: "" };
    const line = (name: string, value: string) => value ? `${name}:${card(value)}\r\n` : "";
    return { text: `BEGIN:VCARD\r\nVERSION:3.0\r\nN:${card(t("last"))};${card(t("first"))};;;\r\nFN:${card(`${t("first")} ${t("last")}`)}\r\n${line("ORG", t("org"))}${line("TITLE", t("title"))}${line("TEL;TYPE=CELL", t("phone"))}${line("EMAIL", t("email"))}${line("URL", t("web"))}${t("address") ? `ADR:;;${card(t("address"))};;;;\r\n` : ""}END:VCARD` };
  }
  if (!t("id") || !t("payee")) return { text: "" };
  if (!/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,64}$/.test(t("id"))) return { text: "", error: "Check the UPI ID. It looks like name@bank." };
  const amount = t("amount"), q = [["pa", t("id")], ["pn", t("payee")]];
  if (amount) { if (!/^\d{1,7}(\.\d{1,2})?$/.test(amount) || !Number(amount)) return { text: "", error: "Enter the amount like 250 or 99.50." }; q.push(["am", Number(amount).toFixed(2)]); }
  q.push(["cu", "INR"]); if (t("note")) q.push(["tn", t("note")]);
  return { text: `upi://pay?${q.map(([k, x]) => `${k}=${encodeURIComponent(x!).replace(/%40/g, "@")}`).join("&")}` };
}

/** What a scanned code holds, in plain words. Only web links may be opened, and only by the person. */
export function describe(text: string): { kind: string; link?: string; host?: string } {
  if (/^https?:\/\//i.test(text)) { try { const u = new URL(text); return { kind: "Web link", link: u.href, host: u.host }; } catch { return { kind: "Text" }; } }
  return { kind: /^WIFI:/i.test(text) ? "Wi-Fi network" : /^BEGIN:VCARD/i.test(text) ? "Contact" : /^upi:/i.test(text) ? "UPI payment" : /^mailto:/i.test(text) ? "Email" : /^tel:/i.test(text) ? "Phone number" : /^BEGIN:VEVENT|^BEGIN:VCALENDAR/i.test(text) ? "Calendar event" : "Text" };
}
