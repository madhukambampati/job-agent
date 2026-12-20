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

/** Validate first so we know whether a later sibling contributes mixed content.
 * In text-bearing elements, preserve the full subtree instead of inserting
 * indentation around inline tags. Only reflow indentation between child tags.
 */
function renderXml(xml: string, indent: string | null): string {
  if (!xml.trim()) throw new Error("There is no XML to read.");
  const toks = tokenize(xml.trim());
  const stack: { start: number; name: string; preserve: boolean; hasMarkup: boolean }[] = [];
  const verbatim = new Map<number, number>();
  let roots = 0;
  for (const [i, t] of toks.entries()) {
    const parent = stack[stack.length - 1];
    if (t.kind === "text" || t.kind === "cdata") {
      if (!parent) {
        if (t.raw.trim()) throw new Error(`Text "${t.raw.trim().slice(0, 30)}" is outside the root element.`);
      } else if (t.kind === "cdata" || /[^ \t\r\n]/.test(t.raw) || !/[\r\n]/.test(t.raw)) {
        parent.preserve = true;
      }
      continue;
    }
    if (t.kind === "close") {
      const top = stack.pop();
      if (top?.name !== t.name) throw new Error(top ? `</${t.name}> closes <${top.name}>, which is still open.` : `</${t.name}> has no matching opening tag.`);
      if (top && (top.preserve || !top.hasMarkup)) verbatim.set(top.start, i);
      continue;
    }
    if (parent) parent.hasMarkup = true;
    if (!parent && (t.kind === "open" || t.kind === "self") && roots++) throw new Error("An XML document has one root element. This one has more.");
    if (t.kind === "open") {
      stack.push({ start: i, name: t.name!, preserve: /\sxml:space\s*=\s*["']preserve["']/.test(t.raw), hasMarkup: false });
    }
  }
  if (stack.length) throw new Error(`<${stack[stack.length - 1]!.name}> is never closed.`);
  if (!roots) throw new Error("There is no root element.");

  const out: string[] = [];
  let depth = 0, length = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!;
    if (t.kind === "text" || (indent === null && t.kind === "comment")) continue;
    if (t.kind === "close") depth--;
    const end = verbatim.get(i);
    const spaces = (indent?.length ?? 0) * depth;
    length += spaces + t.raw.length + 1;
    if (length > 20_000_000) throw new Error("Formatting would produce too much indentation. Try a smaller document.");
    if (indent !== null) out.push(indent.repeat(depth));
    out.push(t.raw);
    if (end !== undefined) {
      while (i < end) {
        const inner = toks[++i]!;
        if (indent !== null || inner.kind !== "comment") out.push(inner.raw);
      }
    } else if (t.kind === "open") depth++;
    if (indent !== null) out.push("\n");
  }
  return out.join("");
}

export const formatXml = (xml: string, indent = "  ") => renderXml(xml, indent);
export const minifyXml = (xml: string) => renderXml(xml, null);
