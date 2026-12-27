import { expect, test } from "vitest";
import { availableTools, searchTools, suggestSearch } from "@platform/core";
import { registry } from "./registry";

const tools = availableTools(registry);
test("owner task queries surface their real tool in the live result limit, including shortcut competition", () => {
  for (const [query, route] of [
    ["make my PDF smaller", "/compress-pdf"], ["combine documents", "/merge-pdf"], ["reduce photo size", "/image-compressor"],
    ["convert iPhone photo", "/heic-to-jpg"], ["make an invoice", "/invoice-generator"], ["invoice maker", "/invoice-generator"],
    ["bill maker", "/invoice-generator"], ["remove bg", "/photo-studio"], ["bg remover", "/photo-studio"],
    ["poster maker", "/design-studio"], ["join videos", "/merge-videos"], ["passport photo size", "/passport-photo"],
    ["extract text from image", "/image-to-text"],
  ]) expect(searchTools(tools, query!).slice(0, 6).map(t => t.route), query).toContain(route);
});
test("shrinking photos ranks the image compressor first, including case and spacing variants", () => {
  for (const query of ["shrink photo", "Shrink   photos", "shrink my photo", "shrink a photo"]) {
    expect(searchTools(tools, query)[0]?.route, query).toBe("/image-compressor");
  }
});
test("live spelling hints remain useful against the full catalogue vocabulary", () => {
  expect(suggestSearch(tools, "imge")).toBe("image");
  expect(suggestSearch(tools, "invoice maker")).toBeNull();
});

test("a close full title beats weaker substrings and preserves useful alternatives", () => {
  for (const query of ["marge pdf", "megre pdf", "merg pdf"]) {
    const matches = searchTools(tools, query);
    expect(matches[0]?.id, query).toBe("merge-pdf");
  }
  expect(searchTools(tools, "marge pdf").map(t => t.id)).toContain("pdf-margins");
  expect(suggestSearch(tools, "marge pdf")).toBe("merge pdf");
  expect(searchTools(tools, "add margins to pdf")[0]?.id).toBe("pdf-margins");
  expect(searchTools(tools, "merge pdt")).toEqual([]);
});
test("broad category searches favour common actions and preserve specific requests", () => {
  expect(searchTools(tools, "PDF").slice(0, 2).map(t => t.id)).toEqual(["merge-pdf", "compress-pdf"]);
  expect(searchTools(tools, "image")[0]?.id).toBe("image-compressor");
  expect(searchTools(tools, "add date to pdf")[0]?.id).toBe("add-date-to-pdf");
});
