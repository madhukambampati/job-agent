import { isSafeLogoDataUrl } from "./engine";

/** Standalone, script-free invoice with real Unicode text and no external resources. */
export function invoiceHtml(sheet: HTMLElement, title: string, locale: string, labels = { items: "Items", scroll: "Scroll sideways to view all invoice columns." }): Blob {
  const doc = document.implementation.createHTMLDocument(title);
  doc.documentElement.lang = /^(en|te|hi|es|ar)(?:-|$)/.test(locale) ? locale : "en";
  doc.documentElement.dir = /^ar(?:-|$)/.test(locale) ? "rtl" : "ltr";
  const charset = doc.createElement("meta"); charset.setAttribute("charset", "utf-8"); doc.head.prepend(charset);
  const policy = doc.createElement("meta"); policy.httpEquiv = "Content-Security-Policy";
  policy.content = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'"; doc.head.append(policy);
  const viewport = doc.createElement("meta"); viewport.name = "viewport"; viewport.content = "width=device-width,initial-scale=1"; doc.head.append(viewport);
  const clone = doc.importNode(sheet, true);
  for (const el of clone.querySelectorAll("p.text-3xl, p.uppercase")) {
    const heading = doc.createElement(el.classList.contains("text-3xl") ? "h1" : "h2");
    heading.className = el.className; heading.textContent = el.textContent; el.replaceWith(heading);
  }
  for (const th of clone.querySelectorAll("th")) th.setAttribute("scope", "col");
  const allowed = new Set(["DIV", "H1", "H2", "P", "SPAN", "DL", "DT", "DD", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "IMG", "BDI", "BR"]);
  for (const el of [clone, ...clone.querySelectorAll("*")]) {
    if (!allowed.has(el.tagName)) { el.replaceWith(doc.createTextNode(el.textContent ?? "")); continue; }
    for (const attribute of [...el.attributes]) if (!["class", "dir", "lang", "src", "alt", "scope"].includes(attribute.name)) el.removeAttribute(attribute.name);
    if (el.tagName === "IMG" && !isSafeLogoDataUrl(el.getAttribute("src") ?? "")) el.remove();
  }
  const header = clone.firstElementChild;
  const titleBlock = header?.querySelector("h1")?.parentElement;
  if (header && titleBlock) header.prepend(titleBlock);
  for (const table of clone.querySelectorAll("table")) {
    const region = doc.createElement("div"); region.className = "invoice-lines"; region.tabIndex = 0;
    region.setAttribute("role", "region"); region.setAttribute("aria-label", labels.items);
    const hint = doc.createElement("p"); hint.className = "invoice-scroll-note"; hint.textContent = labels.scroll;
    table.replaceWith(region); region.append(hint, table);
  }
  doc.body.append(clone);
  const style = doc.createElement("style"); style.textContent = `
    *{box-sizing:border-box}body{margin:0;background:#fff;color:#12233f;overflow-wrap:anywhere;font:16px/1.6 system-ui,"Nirmala UI","Kohinoor Telugu","Kohinoor Devanagari",sans-serif}
    .invoice-sheet{max-width:55rem;margin:2rem auto;padding:2rem}p,h1,h2{margin:0}img{max-width:min(100%,12rem);max-height:5rem;object-fit:contain}dl{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.25rem 1rem}dd{margin:0;white-space:nowrap}
    .invoice-sheet>div:first-child{display:flex;justify-content:space-between;gap:2rem}.invoice-sheet>div:first-child>div{min-width:0;flex:1}.invoice-sheet>div+div{margin-block-start:1.5rem}
    .invoice-lines{max-width:100%;overflow-x:auto;margin-block-start:1.5rem}.invoice-lines:focus-visible{outline:2px solid #0f766e;outline-offset:3px}.invoice-scroll-note{display:none}table{border-collapse:collapse;width:100%;min-width:40rem}th,td{padding:.6rem .4rem;text-align:start;vertical-align:top;border-bottom:1px solid #dce5ec}th{overflow-wrap:normal}td:not(:first-child){white-space:nowrap;overflow-wrap:normal}thead{background:#e1f4f1}
    [class~="block"]{display:block}[class~="text-end"]{text-align:end}[class~="text-xs"]{font-size:.8rem}[class~="text-sm"]{font-size:.9rem}[class~="text-3xl"]{font-size:1.8rem}[class~="font-bold"]{font-weight:700}[class~="font-semibold"]{font-weight:600}
    [class~="text-neutral-500"],[class~="text-neutral-600"],[class~="text-neutral-700"]{color:#475569}div[class~="justify-end"]{display:flex;justify-content:flex-end}[class~="w-72"]{min-width:min(100%,20rem)}[class~="border-t"]{border-top:1px solid #12233f;padding-block-start:.25rem}
    @media(max-width:600px){.invoice-sheet{margin:0;padding:1rem}.invoice-sheet>div:first-child{flex-direction:column;gap:1rem}.invoice-scroll-note{display:block;font-size:.8rem;color:#475569;margin-block-end:.5rem}th,td{padding:.5rem .4rem;font-size:.85rem}}
    @media print{.invoice-sheet{margin:0;max-width:none;padding:0}.invoice-lines{overflow:visible}.invoice-scroll-note{display:none}table{min-width:0}thead{display:table-header-group}tr{break-inside:avoid}}
  `; doc.head.append(style);
  return new Blob(["<!doctype html>\n", doc.documentElement.outerHTML], { type: "text/html;charset=utf-8" });
}
