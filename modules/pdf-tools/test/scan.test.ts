import { expect, it } from "vitest";
import { fullPage, turnCrop, scanBounds } from "../src/engine/scan";

it("preserves the chosen document across four turns", () => {
  const old={left:10,right:5,top:8,bottom:12};
  const first=turnCrop(old);
  expect(first).toEqual({top:10,right:8,bottom:5,left:12});
  expect(scanBounds(400,200,old)).toEqual({x:40,y:16,width:340,height:160});
  expect(scanBounds(200,400,first)).toEqual({x:24,y:40,width:160,height:340});
  expect(turnCrop(turnCrop(turnCrop(first)))).toEqual(old);
});
it("never sends empty dimensions to the canvas and rejects invalid crop requests", () => {
  expect(scanBounds(1,1,{...fullPage,right:95})).toEqual({x:0,y:0,width:1,height:1});
  for (const left of [-1,96,NaN]) expect(()=>scanBounds(100,200,{...fullPage,left})).toThrow();
  expect(()=>scanBounds(0,3,fullPage)).toThrow();
});
