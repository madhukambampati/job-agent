import { expect, it } from "vitest";
import { fileNames, fill, peopleFrom, unknownNames } from "../src/cards/data";

it("reads headed lists and plain names", () => {
  expect(peopleFrom([["Name", "Class"], ["Asha", "8"], ["", ""]])).toEqual({ columns: ["Name", "Class"], rows: [{ Name: "Asha", Class: "8" }] });
  expect(peopleFrom([["Asha"], ["Ravi"]]).rows).toEqual([{ Name: "Asha" }, { Name: "Ravi" }]);
  expect(peopleFrom([["Name"], ["Ravi"]]).rows).toEqual([{ Name: "Ravi" }]);
  expect(peopleFrom([["Name", "Name"], ["a", "b"]]).columns).toEqual(["Name", "Name 2"]);
  expect(() => peopleFrom([[""]])).toThrow();
  expect(() => peopleFrom([["Name", "Class"]])).toThrow();
});
it("fills braces and reports unknown names", () => {
  expect(fill("{name} won {Prize} {x}", { Name: "Asha", Prize: "first" })).toBe("Asha won first {x}");
  expect(unknownNames("{name} {x} {x}", ["Name"])).toEqual(["x"]);
  expect(fileNames([{ n: "A/b" }, { n: "ab" }, { n: "" }], "n")).toEqual(["Ab", "ab-2", "3"]);
});
