import { describe, expect, test } from "vitest";
import { taxAmount } from "../src/engine";
import { SPECS, type Values } from "../src/specs";

const rows = async (id: string, values: Values) => (await SPECS[id].run({ text: "" }, values)).rows;

describe("tip and fuel shares reconcile to the displayed total", () => {
  test.each([
    [100, 0, 3, "100.00", "Person 1 pays", "33.34", "People 2–3 (each)", "33.33"],
    [100, 0, 7, "100.00", "People 1–4 (each)", "14.29", "People 5–7 (each)", "14.28"],
    [37.50, 15, 3, "43.13", "People 1–2 (each)", "14.38", "Person 3 pays", "14.37"],
    [1, 0, 6, "1.00", "People 1–4 (each)", "0.17", "People 5–6 (each)", "0.16"],
    [0.01, 0, 100, "0.01", "Person 1 pays", "0.01", "People 2–100 (each)", "0.00"],
  ])("bill %s with %s percent tip among %s", async (bill, tip, people, total, first, high, last, low) => {
    const result = await rows("tip-calculator", { bill, tip, people });
    expect(result?.slice(1)).toEqual([["Total", total], [first, high], [last, low]]);
  });

  test("equal shares keep their original labels and half-cent tip rounding", async () => {
    expect(await rows("tip-calculator", { bill: 35.50, tip: 15, people: 3 })).toEqual([
      ["Tip", "5.33"], ["Total", "40.83"], ["Each person pays", "13.61"],
    ]);
    expect(await rows("fuel-cost-calculator", { d: 100, eff: 10, unit: "l100", price: 10, people: 4 })).toEqual([
      ["Fuel needed", "10.00 litres"], ["Trip cost", "100.00"], ["Each person", "25.00"],
    ]);
  });

  test("use full volume in all four units, then round and allocate the cost", async () => {
    const fuel = (unit: string) => rows("fuel-cost-calculator", { d: 100, eff: 10, unit, price: 10, people: 3 });
    for (const unit of ["kmpl", "l100"]) {
      expect(await fuel(unit)).toEqual([
        ["Fuel needed", "10.00 litres"], ["Trip cost", "100.00"], ["Person 1 pays", "33.34"], ["People 2–3 (each)", "33.33"],
      ]);
    }
    expect(await fuel("mpgus")).toEqual([
      ["Fuel needed", "23.52 litres"], ["Trip cost", "235.21"], ["Person 1 pays", "78.41"], ["People 2–3 (each)", "78.40"],
    ]);
    expect(await fuel("mpguk")).toEqual([
      ["Fuel needed", "28.25 litres"], ["Trip cost", "282.48"], ["Each person", "94.16"],
    ]);
  });

  test("keep cents even beyond safe integer range at the largest trip settings", async () => {
    const result = await rows("fuel-cost-calculator", { d: 1e7, eff: 0.1, unit: "mpguk", price: 1e6, people: 3 });
    expect(result?.slice(1)).toEqual([
      ["Trip cost", "282,480,936,331,822.16"],
      ["People 1–2 (each)", "94,160,312,110,607.39"],
      ["Person 3 pays", "94,160,312,110,607.38"],
    ]);
  });
});

describe("tax components reconcile to net and gross", () => {
  test.each([["add", 35.50], ["remove", 40.83]])("%s tax, splitting an odd cent", async (mode, amount) => {
    expect(await rows("gst-calculator", { mode, amount, rate: 15 })).toEqual([
      ["Before tax", "35.50"], ["Tax", "5.33"], ["Tax split (CGST + SGST in India)", "2.67 + 2.66"], ["After tax", "40.83"],
    ]);
  });
  test("round a half-cent only once when removing tax", () => {
    expect(taxAmount(0.03, 20, "remove")).toEqual({ net: 0.02, tax: 0.01, gross: 0.03 });
  });
  test("keep the equal-halves row for even cents", async () => {
    expect(await rows("gst-calculator", { mode: "add", amount: 100, rate: 15 })).toEqual([
      ["Before tax", "100.00"], ["Tax", "15.00"], ["Half of the tax (CGST or SGST in India)", "7.50"], ["After tax", "115.00"],
    ]);
  });
});
