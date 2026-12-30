import { describe, expect, it } from "vitest";
import { availableTools, searchTools, suggestSearch, validateRegistry, wordForms, type ToolEntry } from "../src/index";

const tool = (over: Partial<ToolEntry>): ToolEntry => ({
  id: "x",
  name: "X",
  description: "d",
  category: "everyday",
  route: "/x",
  keywords: [],
  formats: { input: [], output: [] },
  processing: "",
  browserRequirements: [],
  privacy: "local-only",
  offline: true,
  status: "available",
  dependencies: [],
  knownLimitations: [],
  ...over,
});

const tools = [
  tool({ id: "regex-tester", name: "Regex Tester", route: "/regex-tester", keywords: ["regular expression", "pattern"], description: "Test patterns" }),
  tool({ id: "markdown-editor", name: "Markdown Editor", route: "/markdown-editor", keywords: ["md", "notes"], description: "Write markdown with a preview" }),
  tool({ id: "planned-thing", name: "Video Editor", route: "/video-editor", status: "planned" }),
];

describe("tool registry", () => {
  it("matches plain-language tasks and localized intent to real tool names", () => {
    const candidates = [tool({ id: "compress-pdf", name: "Compress PDF" }), tool({ id: "merge-pdf", name: "Merge PDF" }), tool({ id: "invoice", name: "Invoice Generator" }), tool({ id: "image", name: "Compress Image" }), tool({ id: "design", name: "Design Studio" }), tool({ id: "heic", name: "HEIC to JPG" }), tool({ id: "repair", name: "Image Watermark Repair" })];
    for (const query of ["make my PDF smaller", "నా PDF చిన్నదిగా చేయి", "pdf का आकार कम करें", "reducir mi pdf", "تصغير ملف pdf"]) expect(searchTools(candidates, query)[0]?.id, query).toBe("compress-pdf");
    for (const query of ["bill maker", "invoice maker", "make an invoice", "బిల్లు తయారు చేయి", "बिल बनाएं", "crear factura", "إنشاء فاتورة"]) expect(searchTools(candidates, query)[0]?.id, query).toBe("invoice");
    expect(searchTools(candidates, "combine documents")[0]?.id).toBe("merge-pdf");
    expect(searchTools(candidates, "reduce photo size")[0]?.id).toBe("image");
    expect(searchTools(candidates, "poster maker")[0]?.id).toBe("design");
    expect(searchTools(candidates, "convert iPhone photo")[0]?.id).toBe("heic");
    // The retired removal aliases must not drive recommendations in any locale.
    for (const query of ["watermark remover", "reparar marca de agua", "వాటర్‌మార్క్ మరమ్మతు"]) {
      expect(searchTools(candidates, query).map(t => t.id)).not.toContain("repair");
    }
  });
  it("offers a spelling correction only for an unambiguous useful edit", () => {
    const candidates = [tool({ name: "Image Converter", keywords: ["image", "photo"] })];
    expect(suggestSearch(candidates, "imge")).toBe("image");
    expect(suggestSearch(candidates, "image")).toBeNull();
    expect(suggestSearch(candidates, "photo")).toBeNull();
    expect(suggestSearch(candidates, "unrelated")).toBeNull();
  });
  it("forgives a single typo only when exact search has no results", () => {
    const candidates = [tool({ id: "image", name: "Image Converter", keywords: ["image", "photo"] }), tool({ id: "word", name: "Word Counter" })];
    for (const query of ["imge", "iamge", "imagee", "inage"]) expect(searchTools(candidates, query)[0]?.id).toBe("image");
    expect(searchTools(candidates, "qr code")).toEqual([]);
    expect(searchTools(candidates, "imge unrelated")).toEqual([]);
    expect(searchTools(candidates, "photo").map((t) => t.id)).toEqual(["image"]);
  });
  it("keeps typo matches in title-first order and rejects any missing term on repeat searches", () => {
    const candidates = [
      tool({ id: "alias", name: "Picture Tools", keywords: ["image converters"] }),
      tool({ id: "partial", name: "Image" }),
      tool({ id: "mixed", name: "Image Tools", keywords: ["converters"] }),
      tool({ id: "title", name: "Image Converter" }),
    ];
    for (const query of ["imge convertr", "convertr imge", "imge convertr"]) {
      expect(searchTools(candidates, query).map(t => t.id)).toEqual(["title", "mixed", "alias"]);
    }
    expect(searchTools(candidates, "imge unknown convertr")).toEqual([]);
    expect(searchTools(candidates, "imge convertr unknown")).toEqual([]);
  });

  it("uses current catalogue tokens when localized aliases or keywords change", () => {
    const entry = tool({ name: "Picture Tools", keywords: ["galaxy"] });
    const candidates = [entry];
    expect(searchTools(candidates, "galxy")).toEqual(candidates);
    entry.keywords = ["imágenes"];
    expect(searchTools(candidates, "galxy")).toEqual([]);
    expect(searchTools(candidates, "imagens")).toEqual(candidates);
    expect(searchTools([tool({ name: "Picture Tools" })], "imagens")).toEqual([]);
  });

  it("finds common tasks in all draft interface languages", () => {
    const candidates = [tool({ id: "photo", name: "Passport Photo Resizer", keywords: ["image", "resize"] }), tool({ id: "pdf", name: "Merge PDF", keywords: ["combine"] }), tool({ id: "interest", name: "Interest Calculator" })];
    for (const query of ["redimensionar foto de pasaporte", "पासपोर्ट फोटो का आकार बदलें", "పాస్‌పోర్ట్ ఫోటో పరిమాణం మార్చు", "تغيير حجم صورة جواز السفر"]) expect(searchTools(candidates, query)[0]?.id, query).toBe("photo");
    for (const query of ["unir PDF", "पीडीएफ जोड़ें", "PDF కలపండి", "دمج PDF"]) expect(searchTools(candidates, query)[0]?.id, query).toBe("pdf");
    for (const query of ["calculadora interés", "ब्याज कैलकुलेटर", "వడ్డీ గణన", "حاسبة فائدة"]) expect(searchTools(candidates, query)[0]?.id, query).toBe("interest");
    expect(searchTools(candidates, "परिचितनहीं")).toEqual([]);
  });
  it("lists only available tools", () => {
    expect(availableTools(tools).map((t) => t.id)).toEqual(["regex-tester", "markdown-editor"]);
  });

  it("ranks name matches above keyword and description matches", () => {
    expect(searchTools(tools, "markdown")[0].id).toBe("markdown-editor");
    expect(searchTools(tools, "pattern").map((t) => t.id)).toEqual(["regex-tester"]);
  });

  it("requires every query word to match", () => {
    expect(searchTools(tools, "regex markdown")).toEqual([]);
  });

  it("understands task phrases, plurals and word endings (QA audit)", () => {
    const more = [
      ...tools,
      tool({ id: "bill-splitter", name: "Bill Splitter", route: "/bill-splitter", keywords: ["split bill"], description: "Share a bill" }),
      tool({ id: "salary", name: "Salary Calculator", route: "/salary", keywords: ["wage"], description: "Pay" }),
      tool({ id: "passport", name: "Passport Photo Maker", route: "/passport", keywords: ["visa photo"], description: "Photos to size" }),
      tool({ id: "pdf-jpg", name: "PDF to JPG", route: "/pdf-jpg", description: "Pages as images" }),
      tool({ id: "jpg-pdf", name: "JPG to PDF", route: "/jpg-pdf", description: "Images as pages" }),
    ];
    expect(searchTools(more, "Split bills")[0].id).toBe("bill-splitter");
    expect(searchTools(more, "Calculate salary")[0].id).toBe("salary");
    expect(searchTools(more, "How do I make a markdown note")[0].id).toBe("markdown-editor");
    // "resize" is in no tool, but two of the three words still name the right one.
    expect(searchTools(more, "Resize passport photo").map((t) => t.id)).toEqual(["passport"]);
    expect(searchTools(more, "pdfs to jpg").map((t) => t.id)).toEqual(["pdf-jpg", "jpg-pdf"]);
    // Half a two-word query is not enough: one common word must not flood the results.
    expect(searchTools(more, "qr pdf")).toEqual([]);
  });

  it("derives singular and stem forms", () => {
    expect(wordForms("bills")).toContain("bill");
    expect(wordForms("copies")).toContain("copy");
    expect(wordForms("boxes")).toContain("box");
    expect(wordForms("calculate")).toContain("calculat");
    expect(wordForms("pass")).toEqual(["pass"]);
  });

  it("ignores case and accents", () => {
    expect(searchTools(tools, "RÉGEX")[0].id).toBe("regex-tester");
  });

  it("returns everything for an empty query", () => {
    expect(searchTools(tools, "  ")).toHaveLength(3);
  });

  it("validates ids, routes and duplicates", () => {
    expect(validateRegistry(tools)).toEqual([]);
    const bad = validateRegistry([tool({ id: "Bad Id", route: "no-slash" }), tool({ id: "a", route: "/a" }), tool({ id: "a", route: "/a" })]);
    expect(bad).toContain("Bad Id: id must be kebab-case");
    expect(bad).toContain("Bad Id: route must be a lowercase path");
    expect(bad).toContain("a: duplicate id");
    expect(bad).toContain("a: duplicate route /a");
  });
});
