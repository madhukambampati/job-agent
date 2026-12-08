import { describe, expect, it } from "vitest";
import { addAsset, duplicateAsset, renameAsset, searchAssets } from "../src/assets/library";

// The library keeps images in memory unless the user ticks "Keep" (never in these tests).
const img = { dataUrl: "data:image/png;base64,iVBORw0KGgo=", width: 10, height: 10 };

describe("asset library (QA audit: rename, duplicate, search)", () => {
  it("renames, duplicates next to the original and searches by name", () => {
    const logo = addAsset({ name: "Company logo.png", ...img });
    const photo = addAsset({ name: "Beach photo.jpg", ...img });
    renameAsset(photo.id, "Beach at sunset.jpg");
    const copy = duplicateAsset(logo.id)!;
    expect(copy.name).toBe("Company logo (copy).png");
    expect(copy.id).not.toBe(logo.id);
    const all = [photo, logo, copy].map((a) => a.id);
    expect(all).toHaveLength(3);
    const list = [{ ...photo, name: "Beach at sunset.jpg" }, logo, copy];
    expect(searchAssets(list, "LOGO").map((a) => a.name)).toEqual(["Company logo.png", "Company logo (copy).png"]);
    expect(searchAssets(list, "beach sunset").map((a) => a.id)).toEqual([photo.id]);
    expect(searchAssets(list, "  ")).toHaveLength(3);
    expect(searchAssets(list, "café")).toEqual([]);
  });
});
