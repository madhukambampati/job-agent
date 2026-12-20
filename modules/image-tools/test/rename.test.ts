import { expect, test } from "vitest";
import { defaults, rename } from "../src/engine/rename";
import { makeZip } from "../src/browser/zip";
import { unzipSync } from "fflate";

test("batch rename keeps file extensions, preserves literal replacements and disambiguates", () => {
  expect(rename(["IMG.jpg","img.JPG"], { ...defaults, base: "Photo" })).toEqual(["Photo.jpg","Photo (2).JPG"]);
  expect(rename(["img.test.png"], { ...defaults, find: "test", replace: "$&", numbered: true, start: "9" })).toEqual(["img.$&-009.png"]);
  expect(() => rename(["a"], { ...defaults, numbered: true, start: "-1" })).toThrow();
  expect(() => rename(["a"], { ...defaults, prefix: "😀".repeat(70) })).toThrow();
});
test("flatten names safely and preserve every file byte in ZIP", async () => {
  const names = rename(["A.pdf", "a.pdf", ".config", "__proto__", "CON", "../unsafe.txt"], defaults);
  expect(names).toEqual(["A.pdf", "a (2).pdf", ".config", "___proto__", "_CON", ".._unsafe.txt"]);
  const zip = await makeZip(names.map((name, i) => ({ name, blob: new Blob([String(i)]) })));
  const output = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  expect(Object.keys(output)).toHaveLength(names.length);
  names.forEach((n,i) => expect(new TextDecoder().decode(output[n])).toEqual(String(i)));
});
