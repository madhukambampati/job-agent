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

it("keeps saved budget lines, consent and currency in one deletable group", () => {
  const groups = groupStoredData([], [
    ["finance.budget.remember", "true"], ["finance.budget.currency", "KWD"],
    ["finance.budget.lines", "[]"], ["finance.expenses.group", "{}"],
  ]);
  expect(groups[0]).toMatchObject({ id: "budget", route: "/budget-planner" });
  expect(groups[0]!.items).toHaveLength(3);
  expect(groups[1]!.items[0]!.key).toBe("finance.expenses.group");
});

it("groups legacy and individual checklist steps with consent, separately from work hours", () => {
  const groups = groupStoredData([], [
    ["newcomer.plan.remember", "true"], ["newcomer.plan.student", "true"],
    ["newcomer.plan.done", "{}"], ["newcomer.plan.done.211", "true"], ["newcomer.hours.shifts", "[]"],
  ]);
  expect(groups[0]).toMatchObject({ id: "settlement", route: "/settlement-planner" });
  expect(groups[0]!.items).toHaveLength(4);
  expect(groups[1]!.items[0]!.key).toBe("newcomer.hours.shifts");
});
