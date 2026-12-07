import { describe, expect, it } from "vitest";
import { groupStoredData } from "./my-data";

describe("My data grouping", () => {
  it("groups this site's storage by what it is, with sizes", () => {
    const g = groupStoredData(
      [["careers.workspace", "x".repeat(100)], ["studio.assets", [{ id: 1 }]]],
      [["careers.remember", "on"], ["site.favourites", "[\"merge-pdf\"]"], ["vite-ui-theme", "dark"], ["invoice.draft", "{}"], ["learn.progress", "{}"]],
    );
    expect(g.map((x) => x.id)).toEqual(["careers", "assets", "learning", "usage", "prefs", "other"]);
    const careers = g[0]!;
    expect(careers.items.map((i) => i.where)).toEqual(["device database", "browser storage"]);
    expect(careers.bytes).toBe(2 * ("careers.workspace".length + 100) + 2 * ("careers.remember".length + 2));
    expect(careers.route).toBe("/careers");
    expect(g.at(-1)!.items[0]!.key).toBe("invoice.draft");
  });

  it("returns nothing when nothing is stored", () => {
    expect(groupStoredData([], [])).toEqual([]);
  });
});
