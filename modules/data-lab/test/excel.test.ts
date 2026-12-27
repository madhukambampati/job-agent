import { readFileSync } from "node:fs";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { checkSize, dateText, sheetName, sheetToCsv, sheetToJson, textToRows, toCell, trimRows } from "../src/excel/engine";
import { readExcel, writeExcel } from "../src/excel/files";
import { QUERIES, resultCsv } from "../src/sql/engine";

const workbook = (name: string, tweak?: (parts: Record<string, Uint8Array>) => void) => {
  const bytes = readFileSync(new URL(`../../../tests/e2e/fixtures/${name}.xlsx`, import.meta.url));
  const parts = unzipSync(bytes);
  tweak?.(parts);
  return new File([new Uint8Array(zipSync(parts))], name + ".xlsx");
};

describe("Excel conversion", () => {
  it("keeps codes, long IDs and phone numbers as text", () => {
    for (const s of ["007", "+919999999999", "1e5", "1234567890123456", "1,000", " 5", "0x10", "-0", "1."]) expect(toCell(s), s).toBe(s);
    expect([toCell("12"), toCell("-3.50"), toCell("0"), toCell("0.5"), toCell("TRUE"), toCell("")]).toEqual([12, -3.5, 0, 0.5, true, null]);
  });
  it("writes dates and times without time-zone changes", () => {
    expect(dateText(new Date(Date.UTC(2026, 0, 31)))).toBe("2026-01-31");
    expect(dateText(new Date(Date.UTC(2026, 0, 31, 9, 4, 59, 999)))).toBe("2026-01-31 09:05:00");
    expect(dateText(new Date(Date.UTC(1899, 11, 30, 14, 30)))).toBe("14:30:00");
  });
  it("trims formatted but empty rows and columns", () => {
    expect(trimRows([["a", null, null], [null, "b", ""], [null, null, null]])).toEqual([["a", null], [null, "b"]]);
    expect(trimRows([[null], [""]])).toEqual([]);
  });
  it("guards formulas in CSV and leaves numbers alone", () => {
    expect(sheetToCsv([["=1+1", -5, "a,b", null, true]], ",", true)).toBe(`'=1+1,-5,"a,b",,true\r\n`);
    expect(sheetToCsv([["=1+1"]], ",", false)).toBe("=1+1\r\n");
  });
  it("names JSON fields from the header, filling blanks and repeats", () => {
    expect(JSON.parse(sheetToJson([["a", "a", null], [1, 2, 3], [4, null, null]], true))).toEqual([{ a: 1, a_2: 2, column3: 3 }, { a: 4, a_2: null, column3: null }]);
    expect(JSON.parse(sheetToJson([["__proto__"], ["x"]], false))).toEqual([["__proto__"], ["x"]]);
  });
  it("reads CSV with any separator, and JSON", () => {
    expect(textToRows("\uFEFFa;b\n1;007\n", true)).toEqual({ kind: "CSV", rows: [["a", "b"], [1, "007"]] });
    expect(textToRows('[{"a":1,"b":{"c":"x"}},{"d":true}]', true)).toEqual({ kind: "JSON", rows: [["a", "b.c", "d"], [1, "x", null], [null, null, true]] });
    expect(() => textToRows("  ", true)).toThrow("empty");
  });
  it("makes sheet names Excel accepts", () => {
    const used = new Set<string>();
    expect(sheetName("a/b:c.csv", used)).toBe("a b c");
    expect(sheetName("A b C.csv", used)).toBe("A b C (2)");
    expect(sheetName("x".repeat(40), used)).toHaveLength(31);
  });
  it("refuses more than a sheet can hold", () => {
    expect(() => checkSize([["x".repeat(32768)]])).toThrow("32,767");
    expect(() => checkSize([Array(16385).fill(1)])).toThrow("16,384");
  });
  it("survives a round trip through a real workbook", async () => {
    const rows = [["name", "code", "n", "ok"], ["తెలుగు <&> \"q\"", "007", 0.1, true], ["=HYPERLINK(1)", "1234567890123456", -12, false], ["two\nlines", null, 9007199254740991, null]];
    const blob = await writeExcel([{ name: "First.csv", rows }, { name: "Second.csv", rows: [["x"]] }]);
    const sheets = await readExcel(new File([blob], "a.xlsx"));
    expect(sheets).toEqual([{ name: "First", rows }, { name: "Second", rows: [["x"]] }]);
  });
  it("leaves hidden rows, columns and both kinds of hidden sheet out unless explicitly chosen", async () => {
    const file = workbook("Publishing");
    let warned = false;
    const sheets = await readExcel(file, { onHidden: () => { warned = true; } });
    expect(warned).toBe(true);
    expect(sheets).toEqual([{ name: "Menu", rows: [["ID", "Price"], ["Seasonal", 2]] }]);
    const all = await readExcel(file, { includeHidden: true });
    expect(all.map(s => s.name)).toEqual(["Menu", "Old", "Working"]);
    for (const secret of ["HIDDENCOL123", "HIDDENROW456", "HIDDENSHEET789", "VERYHIDDEN111"]) expect(JSON.stringify(all)).toContain(secret);
    expect(await readExcel(file)).toEqual(sheets);
  });
  it("uses original row and column positions and absolute worksheet references", async () => {
    const [first] = await readExcel(workbook("book", parts => {
      const sheet = "xl/worksheets/sheet1.xml";
      parts[sheet] = strToU8(strFromU8(parts[sheet]!).replace("<sheetData>", '<cols><col min="2" max="3" hidden="true"/></cols><sheetData>').replace('<row r="2"', '<row hidden="true" r="2"'));
    }));
    expect(first!.rows[0]).toEqual(["Date", "Paid", "Note"]);
    expect(first!.rows).toHaveLength(2);
    expect(first!.rows[1]![1]).toBe(false);
  });
  it("marks missing formula results without exposing formulas or hidden values", async () => {
    const file = workbook("book", parts => {
      const sheet = "xl/worksheets/sheet1.xml";
      parts[sheet] = strToU8(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
        <row r="1"><c r="A1"><f>1-1</f><v>0</v></c><c r="B1"><f>1+1</f></c><c r="C1"/><c r="D1"><f>1+3</f><v/></c></row>
        <row r="2" hidden="1"><c r="A2"><f>3+4</f></c></row>
        <row r="3"><c r="D3"><f t="shared" si="0"/></c></row>
      </sheetData></worksheet>`);
    });
    const [sheet] = await readExcel(file);
    expect(sheet?.missingResults).toBe(3);
    expect(sheet?.rows).toEqual([[0, "[No saved result]", null, "[No saved result]"], [null, null, null, "[No saved result]"]]);
    expect(sheetToCsv(sheet!.rows, ",", true)).not.toContain("1+1");
    expect((await readExcel(file, { includeHidden: true }))[0]?.missingResults).toBe(4);
  });

  it("keeps full elapsed hours, including whole days, without changing ordinary times", async () => {
    const [sheet] = await readExcel(workbook("Hours"));
    expect(sheetToCsv(sheet!.rows, ",", true)).toContain("Batch 2,24:10,09:30:00");
    expect(JSON.parse(sheetToJson(sheet!.rows, true)).map((r: { Elapsed: string }) => r.Elapsed)).toEqual(["2:10", "24:10", "46:10"]);
  });
  it("recognizes built-in duration formats even with a 1904 date system", async () => {
    const [sheet] = await readExcel(workbook("Hours", parts => {
      const styles = "xl/styles.xml", book = "xl/workbook.xml";
      parts[styles] = strToU8(strFromU8(parts[styles]!).replace('<xf numFmtId="164"', '<xf numFmtId="46"'));
      parts[book] = strToU8(strFromU8(parts[book]!).replace("<workbookPr ", '<workbookPr date1904="1" '));
    }));
    expect(sheet!.rows[3]![1]).toBe("46:10:00");
  });
  it("explains files it can't open", async () => {
    await expect(readExcel(new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])], "a.xls"))).rejects.toThrow("save it as .xlsx");
    await expect(readExcel(new File(["hello"], "a.xlsx"))).rejects.toThrow("isn't an Excel workbook");
  });
});

describe("SQL results", () => {
  it("saves CSV that Excel can open safely", () => {
    expect(resultCsv({ sql: "", columns: ["a"], rows: [["=x"], [null], [2]], total: 3 }).replace(/\r/g, "")).toBe("\uFEFFa\n'=x\n\n2\n");
    expect(QUERIES.every(q => q.sql.trim().endsWith(";"))).toBe(true);
  });
});
