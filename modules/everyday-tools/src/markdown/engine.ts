import { micromark } from "micromark";
import { gfm, gfmHtml } from "micromark-extension-gfm";

/**
 * Renders CommonMark + GitHub Flavored Markdown (tables, task lists, strikethrough,
 * autolinks, footnotes) to HTML.
 *
 * Safety: micromark escapes raw HTML in the source (allowDangerousHtml is off) and drops
 * dangerous link protocols such as javascript: (allowDangerousProtocol is off), so the output
 * can be inserted into the page without running anything the author typed.
 */
export function renderMarkdown(src: string): string {
  return micromark(src, {
    extensions: [gfm()],
    htmlExtensions: [gfmHtml()],
    allowDangerousHtml: false,
    allowDangerousProtocol: false,
  })
    // Task-list checkboxes have no label of their own; name them so screen readers say what they mean.
    // Raw HTML in the source is escaped, so these exact tags can only come from the GFM extension.
    .replaceAll('<input type="checkbox" disabled="" checked="" />', '<input type="checkbox" disabled="" checked="" aria-label="Done" />')
    .replaceAll('<input type="checkbox" disabled="" />', '<input type="checkbox" disabled="" aria-label="Not done" />');
}

/**
 * Replaces remote images in rendered HTML with a text placeholder, so the preview makes no
 * request to a third-party server (which would reveal the reader's IP address and can be
 * used as a tracking pixel) unless the user turns remote images on.
 */
export function blockRemoteImages(html: string): string {
  return html.replace(/<img src="([^"]*)" alt="([^"]*)"(?: title="[^"]*")? \/>/g, (_m, _src: string, alt: string) =>
    `<span class="md-img-blocked" role="img" aria-label="Image not loaded: ${alt || "no description"}">[image${alt ? `: ${alt}` : ""}]</span>`);
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const EXPORT_CSS = `body{font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans",sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#1a1a1a}
pre{background:#f4f4f5;padding:1rem;overflow:auto;border-radius:6px}code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.92em}
table{border-collapse:collapse}th,td{border:1px solid #d4d4d8;padding:.35rem .6rem}blockquote{border-left:4px solid #d4d4d8;margin:0;padding-left:1rem;color:#52525b}
li:has(> input[type="checkbox"], > p:first-child > input[type="checkbox"]){list-style:none;margin-inline-start:-1.3em}
input[type="checkbox"]{margin-inline-end:.4em;vertical-align:middle}img{max-width:100%}`;

/** A self-contained HTML document. Its CSP blocks every script, so it is safe to open anywhere. */
export function standaloneHtml(title: string, markdown: string, lang = "en"): string {
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline'">
<title>${escapeHtml(title || "Document")}</title>
<style>${EXPORT_CSS}</style>
</head>
<body>
${renderMarkdown(markdown)}
</body>
</html>
`;
}

export interface TextStats {
  words: number;
  characters: number;
  lines: number;
  /** Minutes at 200 words per minute, rounded up; 0 for empty text. */
  readingMinutes: number;
}

export function stats(text: string): TextStats {
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’_-]*/gu)?.length ?? 0;
  return {
    words,
    characters: [...text].length,
    lines: text === "" ? 0 : text.split("\n").length,
    readingMinutes: words ? Math.ceil(words / 200) : 0,
  };
}

/** The first "# heading" in the document, used as the default export file name. */
export function firstHeading(markdown: string): string | null {
  const m = /^#{1,6}[ \t]+(.+?)[ \t#]*$/m.exec(markdown);
  return m ? m[1].trim() : null;
}

export function fileSlug(name: string, fallback = "document"): string {
  const s = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 80);
  return s || fallback;
}

// ---------------------------------------------------------------- editing commands

export interface Edit {
  text: string;
  selectionStart: number;
  selectionEnd: number;
}

/** Wraps the selection in a marker (e.g. ** for bold), or removes it if already wrapped. */
export function toggleWrap(e: Edit, marker: string, placeholder = "text"): Edit {
  const { text, selectionStart: s, selectionEnd: t } = e;
  const before = text.slice(s - marker.length, s);
  const after = text.slice(t, t + marker.length);
  if (before === marker && after === marker) {
    return {
      text: text.slice(0, s - marker.length) + text.slice(s, t) + text.slice(t + marker.length),
      selectionStart: s - marker.length,
      selectionEnd: t - marker.length,
    };
  }
  const inner = text.slice(s, t) || placeholder;
  return {
    text: text.slice(0, s) + marker + inner + marker + text.slice(t),
    selectionStart: s + marker.length,
    selectionEnd: s + marker.length + inner.length,
  };
}

/** Adds a prefix (e.g. "## ", "- ", "> ") to every selected line, or removes it if all have it. */
export function toggleLinePrefix(e: Edit, prefix: string): Edit {
  const { text, selectionStart: s, selectionEnd: t } = e;
  const lineStart = text.lastIndexOf("\n", s - 1) + 1;
  const endNl = text.indexOf("\n", t);
  const lineEnd = endNl === -1 ? text.length : endNl;
  const lines = text.slice(lineStart, lineEnd).split("\n");
  const numbered = prefix === "1. ";
  const has = (l: string) => (numbered ? /^\d+\. /.test(l) : l.startsWith(prefix));
  const all = lines.every(has);
  const next = lines.map((l, i) => {
    if (all) return numbered ? l.replace(/^\d+\. /, "") : l.slice(prefix.length);
    // Replace an existing heading level instead of stacking "## # ".
    const base = prefix.startsWith("#") ? l.replace(/^#{1,6} /, "") : l;
    return (numbered ? `${i + 1}. ` : prefix) + base;
  });
  const block = next.join("\n");
  return { text: text.slice(0, lineStart) + block + text.slice(lineEnd), selectionStart: lineStart, selectionEnd: lineStart + block.length };
}

/** Inserts a block of text on its own lines at the cursor, selecting `select` inside it. */
export function insertBlock(e: Edit, block: string, select?: string): Edit {
  const { text, selectionStart: s, selectionEnd: t } = e;
  const pre = s > 0 && text[s - 1] !== "\n" ? "\n\n" : "";
  const post = t < text.length && text[t] !== "\n" ? "\n\n" : "";
  const inserted = pre + block + post;
  const at = s + pre.length + (select ? Math.max(0, block.indexOf(select)) : block.length);
  return { text: text.slice(0, s) + inserted + text.slice(t), selectionStart: at, selectionEnd: at + (select?.length ?? 0) };
}

export function insertLink(e: Edit): Edit {
  const { text, selectionStart: s, selectionEnd: t } = e;
  const label = text.slice(s, t) || "link text";
  const snippet = `[${label}](https://)`;
  const urlAt = s + label.length + 3;
  return { text: text.slice(0, s) + snippet + text.slice(t), selectionStart: urlAt, selectionEnd: urlAt + "https://".length };
}

export const TABLE_TEMPLATE = "| Column 1 | Column 2 |\n| --- | --- |\n| Cell | Cell |";
export const CODE_TEMPLATE = "```\ncode\n```";
