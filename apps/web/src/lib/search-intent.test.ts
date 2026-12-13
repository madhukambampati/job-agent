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
