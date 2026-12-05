import { describe, expect, it } from "vitest";
import {
  blockRemoteImages, fileSlug, firstHeading, insertBlock, insertLink, renderMarkdown, standaloneHtml, stats, TABLE_TEMPLATE, toggleLinePrefix, toggleWrap,
} from "../src/markdown/engine";

describe("renderMarkdown", () => {
  it("renders CommonMark", () => {
    expect(renderMarkdown("# Title\n\n**bold** and *em*")).toBe("<h1>Title</h1>\n<p><strong>bold</strong> and <em>em</em></p>");
  });

  it("renders GFM tables, task lists, strikethrough and autolinks", () => {
    const html = renderMarkdown("| a | b |\n| - | - |\n| 1 | 2 |\n\n- [x] done\n- [ ] todo\n\n~~old~~ https://example.com");
    expect(html).toContain("<table>");
    expect(html).toContain('<input type="checkbox" disabled="" checked="" aria-label="Done" />');
    expect(html).toContain("<del>old</del>");
    expect(html).toContain('<a href="https://example.com">https://example.com</a>');
  });

  describe("XSS: author input never becomes active HTML", () => {
    it.each([
      "<script>alert(1)</script>",
      "<img src=x onerror=alert(1)>",
      '<a href="javascript:alert(1)">x</a>',
      "<iframe src='https://evil.example'></iframe>",
      "<svg onload=alert(1)>",
      "<style>body{display:none}</style>",
    ])("escapes raw HTML: %s", (src) => {
      const html = renderMarkdown(src);
      expect(html).not.toMatch(/<(script|img|a |iframe|svg|style)/i);
      expect(html).toContain("&lt;");
    });

    it.each([
      "[x](javascript:alert(1))",
      "[x](JaVaScRiPt:alert(1))",
      "[x](vbscript:msgbox(1))",
      "[x](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)",
      "![x](javascript:alert(1))",
      "<javascript:alert(1)>",
    ])("drops dangerous link protocols: %s", (src) => {
      // Visible link text may still read "javascript:…" (inert); no href/src may carry it.
      expect(renderMarkdown(src)).not.toMatch(/(href|src)="\s*(javascript|vbscript|data):/i);
    });

    it("escapes attribute-breaking characters in URLs and titles", () => {
      const html = renderMarkdown('[x](https://a.example/"onmouseover="alert(1) "t\\"itle")');
      expect(html).not.toMatch(/"\s*onmouseover=/);
    });
  });
});

describe("blockRemoteImages", () => {
  it("replaces images with an inert placeholder", () => {
    const html = blockRemoteImages(renderMarkdown('![a "logo"](https://tracker.example/p.gif "t") and ![](https://x.example/y.png)'));
    expect(html).not.toContain("<img");
    expect(html).toContain("[image: a &quot;logo&quot;]");
    expect(html).toContain("[image]");
  });
});

describe("standaloneHtml", () => {
  it("escapes the title and blocks scripts with a CSP", () => {
    const doc = standaloneHtml("</title><script>x</script>", "hi");
    expect(doc).toContain("<title>&lt;/title&gt;&lt;script&gt;x&lt;/script&gt;</title>");
    expect(doc).toContain("default-src 'none'");
    expect(doc).toContain("<p>hi</p>");
  });
});

describe("stats", () => {
  it("counts words in any script, characters by code point, and reading time", () => {
    expect(stats("")).toEqual({ words: 0, characters: 0, lines: 0, readingMinutes: 0 });
    expect(stats("Hello world\nనమస్కారం ప్రపంచం")).toMatchObject({ words: 4, lines: 2 });
    expect(stats("😀😀").characters).toBe(2);
    expect(stats("word ".repeat(201)).readingMinutes).toBe(2);
    expect(stats("don't stop").words).toBe(2);
  });
});

describe("headings and file names", () => {
  it("finds the first heading", () => {
    expect(firstHeading("intro\n## My Notes ##\n# Later")).toBe("My Notes");
    expect(firstHeading("no heading")).toBeNull();
  });
  it("makes safe file slugs", () => {
    expect(fileSlug("Résumé: Q4 / Plan!")).toBe("resume-q4-plan");
    expect(fileSlug("???")).toBe("document");
  });
});

describe("editing commands", () => {
  const at = (text: string, s: number, t = s) => ({ text, selectionStart: s, selectionEnd: t });

  it("wraps and unwraps the selection", () => {
    const bold = toggleWrap(at("make this bold", 10, 14), "**");
    expect(bold.text).toBe("make this **bold**");
    expect(bold.text.slice(bold.selectionStart, bold.selectionEnd)).toBe("bold");
    expect(toggleWrap(bold, "**").text).toBe("make this bold");
  });

  it("inserts a placeholder when nothing is selected", () => {
    const r = toggleWrap(at("", 0), "*", "italic");
    expect(r.text).toBe("*italic*");
    expect(r.text.slice(r.selectionStart, r.selectionEnd)).toBe("italic");
  });

  it("toggles line prefixes across a multi-line selection", () => {
    const listed = toggleLinePrefix(at("a\nb\nc", 0, 3), "- ");
    expect(listed.text).toBe("- a\n- b\nc");
    expect(toggleLinePrefix(listed, "- ").text).toBe("a\nb\nc");
    expect(toggleLinePrefix(at("x\ny", 0, 3), "1. ").text).toBe("1. x\n2. y");
  });

  it("replaces heading levels instead of stacking them", () => {
    expect(toggleLinePrefix(at("# Title", 3), "## ").text).toBe("## Title");
  });

  it("inserts blocks on their own lines", () => {
    expect(insertBlock(at("before", 6), TABLE_TEMPLATE).text).toBe(`before\n\n${TABLE_TEMPLATE}`);
  });

  it("inserts a link and selects the URL", () => {
    const r = insertLink(at("see docs", 4, 8));
    expect(r.text).toBe("see [docs](https://)");
    expect(r.text.slice(r.selectionStart, r.selectionEnd)).toBe("https://");
  });
});

describe("task lists", () => {
  it("labels task checkboxes and cannot be spoofed from raw HTML", () => {
    const html = renderMarkdown('- [x] done\n- [ ] todo\n\n<input type="checkbox" disabled="" />');
    expect(html).toContain('checked="" aria-label="Done"');
    expect(html).toContain('aria-label="Not done"');
    expect(html.match(/<input/g)).toHaveLength(2);
    expect(html).toContain("&lt;input");
  });
});
