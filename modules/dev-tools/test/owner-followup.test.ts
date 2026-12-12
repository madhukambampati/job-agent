import { expect, test } from "vitest";
import * as E from "../src/engine";
import { SPECS } from "../src/specs";

test.each(["84, తెలుగు, 30","84, -3, 30","84, 0, 30","84,,30","3.5 30"])("reject the entire GCD list %s", s=>expect(()=>E.gcdLcm(s)).toThrow());
test("exact tiny grouped and compact decimals",()=>{
  const result=Object.fromEntries(E.numberFormats("0.000000123456"));
  for(const k of ["Indian grouping (lakh, crore)","International grouping","Compact"]) expect(result[k]).toBe("0.000000123456");
  expect(result["European style"]).toBe("0,000000123456");
});
test("Toronto gap, repeated hour and invalid calendar dates are not silently shifted",()=>{
  for(const date of ["2027-03-14 02:30","2027-11-07 01:30","2027-02-29 15:00"]) expect(()=>E.zonedTime(date,"America/Toronto")).toThrow();
  expect(E.zonedTime("2027-03-14 03:30","America/Toronto").toISOString()).toBe("2027-03-14T07:30:00.000Z");
});
test("invalid counts never roll",()=>{
  for(const count of [0,-1,1.3,101]) expect(()=>SPECS["dice-roller"]!.run({text:"",text2:""},{kind:"coin",count})).toThrow();
});
test("non-Latin bank identifiers are not formatted",()=>{
  expect(E.validateIban("DE12 తెలుగు 3456").formatted).toBe("");
  expect(E.validateIban("DE12 ß 3456").formatted).toBe("");
});
test("mention final punctuation is excluded",()=>expect(E.extract("@tester.. and @case.one.","mentions")).toEqual(["@tester","@case.one"]));
test("reversing respects marks and original line order",()=>expect(E.upsideDown("a\u0301b\nతెలుగు")).toBe("qɐ\u0301\nగులుతె"));
test("repeated email defang",()=>expect(E.defang(E.defang("me@example.org"))).toBe("me[@]example[.]org"));
