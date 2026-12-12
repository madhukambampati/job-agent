import { expect, test } from "vitest";
import { translateSearch } from "../src/search-aliases";

test("cached intent matches keep Unicode word boundaries and work repeatedly", () => {
  for (let i = 0; i < 3; i++) {
    expect(translateSearch("photo invoice")).toBe("photo invoice");
    expect(translateSearch("mi factura")).toMatch(/^ *invoice$/);
    expect(translateSearch("facturador")).toBe("facturador");
    expect(translateSearch("ఫోటో ఫోటో")).toBe("photo photo");
    expect(translateSearch("دمج المستندات")).toBe("merge pdf");
  }
});
