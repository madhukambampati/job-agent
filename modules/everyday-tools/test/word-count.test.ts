import { expect, it, vi } from "vitest";
import { stats } from "../src/text/engine";

it("agrees with the browser for ASCII and multilingual text, including joined graphemes", () => {
  const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const words = new Intl.Segmenter(undefined, { granularity: "word" });
  const ascii = Array.from({ length: 128 }, (_, i) => String.fromCharCode(i)).join("");
  for (const s of ["", ascii, "\r\n\r\r\n\n", "\t\r \n\v\f", "a \u0301", "👩🏾‍🌾  చేను\nनमस्ते!", "é\t你好", "don't 90.9% 3,000.00"]) {
    expect(stats(s)).toMatchObject({
      characters: [...graphemes.segment(s)].length,
      charactersNoSpaces: [...graphemes.segment(s.replace(/\s/g, ""))].length,
      words: [...words.segment(s)].filter(part => part.isWordLike).length,
    });
  }
});

it("keeps the code point fallback when Segmenter is unavailable", async () => {
  vi.resetModules();
  vi.stubGlobal("Intl", {});
  try {
    const fallback = await import("../src/text/engine");
    for (const s of ["one\r\ntwo", "e\u0301\r\n👋"]) {
      expect(fallback.stats(s)).toMatchObject({
        characters: [...s].length,
        charactersNoSpaces: [...s.replace(/\s/g, "")].length,
      });
    }
  } finally {
    vi.unstubAllGlobals();
    vi.resetModules();
  }
});
