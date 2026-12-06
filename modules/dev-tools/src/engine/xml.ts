/** A small XML pretty-printer and well-formedness checker (no DTDs, no external entities are ever loaded). */

export type Tok = { kind: "open" | "close" | "self" | "text" | "comment" | "cdata" | "pi" | "doctype"; raw: string; name?: string };

export function tokenize(xml: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  while (i < xml.length) {
    if (xml.startsWith("<!--", i)) { const e = xml.indexOf("-->", i); if (e < 0) throw new Error("A comment (<!--) is never closed."); toks.push({ kind: "comment", raw: xml.slice(i, e + 3) }); i = e + 3; continue; }
    if (xml.startsWith("<![CDATA[", i)) { const e = xml.indexOf("]]>", i); if (e < 0) throw new Error("A CDATA section is never closed."); toks.push({ kind: "cdata", raw: xml.slice(i, e + 3) }); i = e + 3; continue; }
    if (xml.startsWith("<?", i)) { const e = xml.indexOf("?>", i); if (e < 0) throw new Error("A <? declaration is never closed."); toks.push({ kind: "pi", raw: xml.slice(i, e + 2) }); i = e + 2; continue; }
    if (xml.startsWith("<!", i)) { let depth = 0, j = i; for (; j < xml.length; j++) { if (xml[j] === "[") depth++; else if (xml[j] === "]") depth--; else if (xml[j] === ">" && depth <= 0) break; } toks.push({ kind: "doctype", raw: xml.slice(i, j + 1) }); i = j + 1; continue; }
    if (xml[i] === "<") {
      let j = i + 1, q: string | null = null;
      for (; j < xml.length; j++) { const c = xml[j]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === ">") break; }
      if (j >= xml.length) throw new Error(`A tag starting "${xml.slice(i, i + 20)}" is never closed with >.`);
      const raw = xml.slice(i, j + 1);
      const m = /^<\/?\s*([^\s/>]+)/.exec(raw);
      if (!m) throw new Error(`"${raw.slice(0, 30)}" isn't a valid tag.`);
      toks.push({ kind: raw[1] === "/" ? "close" : raw.endsWith("/>") ? "self" : "open", raw, name: m[1] });
      i = j + 1; continue;
    }
    const e = xml.indexOf("<", i);
    const raw = xml.slice(i, e < 0 ? xml.length : e);
    toks.push({ kind: "text", raw });
    i = e < 0 ? xml.length : e;
  }
  return toks;
}

/** Checks nesting and returns the document re-indented. Text with mixed content keeps its spacing. */
export function formatXml(xml: string, indent = "  "): string {
  if (!xml.trim()) throw new Error("There is no XML to read.");
  const toks = tokenize(xml.trim());
  const stack: string[] = [];
  const out: string[] = [];
  let roots = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!;
    const pad = indent.repeat(stack.length);
    if (t.kind === "text") {
      if (!t.raw.trim()) continue;
      if (!stack.length) throw new Error(`Text "${t.raw.trim().slice(0, 30)}" is outside the root element.`);
      out.push(pad + t.raw.trim());
      continue;
    }
    if (t.kind === "open") {
      if (!stack.length && roots++) throw new Error("An XML document has one root element; this one has more.");
      // <a>text</a> stays on one line.
      const n1 = toks[i + 1], n2 = toks[i + 2];
      if (n1?.kind === "text" && n2?.kind === "close" && n2.name === t.name && !n1.raw.includes("\n")) { out.push(pad + t.raw + n1.raw.trim() + n2.raw); i += 2; if (!stack.length) {} continue; }
      if (n1?.kind === "close" && n1.name === t.name) { out.push(pad + t.raw + n1.raw); i += 1; continue; }
      out.push(pad + t.raw); stack.push(t.name!); continue;
    }
    if (t.kind === "close") {
      const top = stack.pop();
      if (top !== t.name) throw new Error(top ? `</${t.name}> closes <${top}>, which is still open.` : `</${t.name}> has no matching opening tag.`);
      out.push(indent.repeat(stack.length) + t.raw); continue;
    }
    if (t.kind === "self" && !stack.length && roots++) throw new Error("An XML document has one root element; this one has more.");
    out.push(pad + t.raw);
  }
  if (stack.length) throw new Error(`<${stack[stack.length - 1]}> is never closed.`);
  if (!roots) throw new Error("There is no root element.");
  return out.join("\n") + "\n";
}

export const minifyXml = (xml: string) => { formatXml(xml); return tokenize(xml.trim()).filter((t) => t.kind !== "comment" && !(t.kind === "text" && !t.raw.trim())).map((t) => t.raw).join(""); };
