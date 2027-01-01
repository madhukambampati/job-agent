import { beginToolOperation } from "@platform/core";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Button, downloadFile, printElement, readTextFile, useRememberedDraft, usePreference } from "@platform/ui";
import {
  blockRemoteImages, CODE_TEMPLATE, fileSlug, firstHeading, insertBlock, insertLink, renderMarkdown, standaloneHtml, stats, TABLE_TEMPLATE, toggleLinePrefix, toggleWrap, type Edit,
} from "./engine";
import "./markdown.css";

const STARTER = `# Untitled document

Write **Markdown** on the left and see the result here.

## What you can use

- *Italic*, **bold**, ~~strikethrough~~ and \`inline code\`
- [Links](https://commonmark.org/help/) and autolinks: https://example.com
- Task lists:
  - [x] Write a draft
  - [ ] Review it

| Shortcut | Action |
| --- | --- |
| Ctrl/⌘ + B | Bold |
| Ctrl/⌘ + I | Italic |
| Ctrl/⌘ + K | Link |

> Raw HTML is shown as text rather than rendered, so pasted content can't run scripts.

\`\`\`
code blocks keep their spacing
\`\`\`
`;

const MAX_FILE = 5 * 1024 * 1024;
type Layout = "split" | "write" | "preview";

export default function MarkdownEditor() {
  const { value: text, setValue: setText, remember: keep, setRemember: setKeep, warning } =
    useRememberedDraft("md.draft", STARTER, "md.keepDraft");
  const [layout, setLayout] = usePreference<Layout>("md.layout", "split", ["split", "write", "preview"]);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const deferred = useDeferredValue(text);
  const [remoteImages, setRemoteImages] = useState(false);
  const html = useMemo(() => renderMarkdown(deferred), [deferred]);
  const shown = useMemo(() => (remoteImages ? html : blockRemoteImages(html)), [html, remoteImages]);
  // Only add tab stops where the preview has a nested horizontal scroll area.
  // This leaves the rendered export and code whitespace untouched.
  useEffect(() => {
    const root = preview.current;
    if (!root || layout === "write") return;
    const blocks = root.querySelectorAll<HTMLElement>("pre, table");
    if (!blocks.length) return;
    const sync = () => {
      for (const block of blocks) {
        if (block.scrollWidth > block.clientWidth) block.tabIndex = 0;
        else block.removeAttribute("tabindex");
      }
    };
    sync();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(sync) : undefined;
    observer?.observe(root);
    root.addEventListener("load", sync, true);
    return () => {
      observer?.disconnect();
      root.removeEventListener("load", sync, true);
    };
  }, [shown, layout]);
  const hasImages = html.includes("<img ");
  const s = useMemo(() => stats(text), [text]);
  const name = fileSlug(firstHeading(text) ?? "document");

  // Warn before leaving with unsaved work that isn't being kept in the browser.
  useEffect(() => {
    if (!dirty || keep) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty, keep]);

  function apply(fn: (e: Edit) => Edit) {
    const el = area.current;
    if (!el) return;
    const next = fn({ text, selectionStart: el.selectionStart, selectionEnd: el.selectionEnd });
    setText(next.text);
    setDirty(true);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.selectionStart, next.selectionEnd);
    });
  }

  function exportHtml() {
    const operation = beginToolOperation();
    const output = standaloneHtml(firstHeading(text) ?? "Document", text, document.documentElement.lang || "en");
    downloadFile(`${name}.html`, output, "text/html;charset=utf-8");
    // Explicit conversion only. Ignore the demo, empty documents and live typing.
    if (operation.active && text !== STARTER && text.trim() && output.endsWith("</html>\n")) {
      const body = output.slice(output.indexOf("<body>") + 6, output.lastIndexOf("</body>"));
      if (body.trim()) operation.success();
    }
  }

  function flash(msg: string) {
    setMessage(msg);
    setTimeout(() => setMessage(null), 2500);
  }

  const tools: { label: string; title: string; run: () => void; className?: string }[] = [
    { label: "B", title: "Bold (Ctrl/⌘+B)", run: () => apply((e) => toggleWrap(e, "**", "bold")), className: "font-bold" },
    { label: "I", title: "Italic (Ctrl/⌘+I)", run: () => apply((e) => toggleWrap(e, "*", "italic")), className: "italic" },
    { label: "S", title: "Strikethrough", run: () => apply((e) => toggleWrap(e, "~~", "text")), className: "line-through" },
    { label: "H1", title: "Heading 1", run: () => apply((e) => toggleLinePrefix(e, "# ")) },
    { label: "H2", title: "Heading 2", run: () => apply((e) => toggleLinePrefix(e, "## ")) },
    { label: "H3", title: "Heading 3", run: () => apply((e) => toggleLinePrefix(e, "### ")) },
    { label: "• List", title: "Bulleted list", run: () => apply((e) => toggleLinePrefix(e, "- ")) },
    { label: "1. List", title: "Numbered list", run: () => apply((e) => toggleLinePrefix(e, "1. ")) },
    { label: "☐ Task", title: "Task list", run: () => apply((e) => toggleLinePrefix(e, "- [ ] ")) },
    { label: "❝ Quote", title: "Quote", run: () => apply((e) => toggleLinePrefix(e, "> ")) },
    { label: "</>", title: "Inline code", run: () => apply((e) => toggleWrap(e, "`", "code")), className: "font-mono" },
    { label: "Code block", title: "Code block", run: () => apply((e) => insertBlock(e, CODE_TEMPLATE, "code")) },
    { label: "Link", title: "Link (Ctrl/⌘+K)", run: () => apply(insertLink) },
    { label: "Table", title: "Table", run: () => apply((e) => insertBlock(e, TABLE_TEMPLATE, "Column 1")) },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input ref={fileInput} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" className="hidden" onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (dirty && !window.confirm("Replace the current document with this file? Unsaved changes will be lost.")) return;
          try {
            setText(await readTextFile(file, MAX_FILE));
            setDirty(false);
            flash(`Opened ${file.name}`);
          } catch (err) {
            flash(err instanceof Error ? err.message : "Could not open this file.");
          }
        }} />
        <Button onClick={() => fileInput.current?.click()}>Open file</Button>
        <Button onClick={() => { downloadFile(`${name}.md`, text, "text/markdown;charset=utf-8"); setDirty(false); }}>Save .md</Button>
        <Button onClick={exportHtml}>Export HTML</Button>
        <Button onClick={async () => {
          try { await navigator.clipboard.writeText(html); flash("HTML copied"); } catch { flash("Your browser blocked clipboard access."); }
        }}>Copy HTML</Button>
        <Button onClick={() => { if (layout === "write") setLayout("split"); requestAnimationFrame(() => printElement(preview.current)); }}>Print / PDF</Button>
        <div role="radiogroup" aria-label="Layout" className="ms-auto inline-flex rounded-lg border p-0.5">
          {(["write", "split", "preview"] as const).map((l) => (
            <button key={l} role="radio" aria-checked={layout === l} onClick={() => setLayout(l)}
              className={`rounded-md px-3 py-1 text-xs font-semibold capitalize ${layout === l ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>{l}</button>
          ))}
        </div>
      </div>

      <div role="toolbar" aria-label="Formatting" aria-controls="md-input" className="flex flex-wrap gap-1 rounded-xl border bg-card p-1.5">
        {tools.map((t) => (
          <button key={t.title} type="button" title={t.title} onClick={t.run} disabled={layout === "preview"}
            className={`rounded-md px-2.5 py-1 text-sm hover:bg-muted disabled:opacity-40 ${t.className ?? ""}`}>
            <span aria-hidden="true">{t.label}</span><span className="sr-only">{t.title}</span>
          </button>
        ))}
      </div>

      <div className={`grid grid-cols-1 gap-3 [&>*]:min-w-0 ${layout === "split" ? "md:grid-cols-2" : ""}`}>
        <div className={layout === "preview" ? "hidden" : ""}>
          <label htmlFor="md-input" className="sr-only">Markdown source</label>
          <textarea
            id="md-input"
            ref={area}
            value={text}
            onChange={(e) => { setText(e.target.value); setDirty(true); }}
            onKeyDown={(e) => {
              if (!(e.ctrlKey || e.metaKey)) return;
              const k = e.key.toLowerCase();
              if (k === "b") { e.preventDefault(); apply((x) => toggleWrap(x, "**", "bold")); }
              if (k === "i") { e.preventDefault(); apply((x) => toggleWrap(x, "*", "italic")); }
              if (k === "k") { e.preventDefault(); apply(insertLink); }
            }}
            spellCheck
            className="h-[65vh] min-h-80 w-full resize-y rounded-xl border bg-background p-4 font-mono text-sm leading-relaxed outline-none focus-visible:outline-2 focus-visible:outline-primary"
          />
        </div>
        <div className={layout === "write" ? "hidden" : ""}>
          <div
            ref={preview}
            tabIndex={0}
            aria-label="Preview"
            role="region"
            className="md-preview h-[65vh] min-h-80 overflow-auto rounded-xl border bg-card p-5"
            // Safe: renderMarkdown escapes raw HTML and strips dangerous URL protocols (see engine tests).
            dangerouslySetInnerHTML={{ __html: shown }}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <span>{s.words.toLocaleString()} words</span>
        <span>{s.characters.toLocaleString()} characters</span>
        <span>{s.lines.toLocaleString()} lines</span>
        <span>{s.readingMinutes} min read</span>
        <span role="status" aria-live="polite" className="font-medium text-foreground">{message}</span>
        {hasImages && (
          <label className="flex items-center gap-2" title="Loading an image contacts the server that hosts it, which can see your IP address.">
            <input type="checkbox" checked={remoteImages} onChange={(e) => setRemoteImages(e.target.checked)} className="accent-[var(--primary)]" />
            Load remote images (contacts their servers)
          </label>
        )}
        <label className="ms-auto flex items-center gap-2">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="accent-[var(--primary)]" />
          Keep draft in this browser
        </label>
      </div>
      {warning && <p role="alert">{warning}</p>}
      <p className="text-xs text-muted-foreground">
        {keep
          ? "Your draft is saved in this browser's storage on this device only. Browsers can clear storage, so save a .md copy of anything important."
          : "Your draft is not saved anywhere until you choose Save .md. Turn on \"Keep draft in this browser\" to have it remembered on this device."}
      </p>
    </div>
  );
}
