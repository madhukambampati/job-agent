import { expect, test } from "vitest";
import { gridTiles } from "../src/engine/effects";
test("a tile needs at least one pixel in each direction",()=>{
  expect(()=>gridTiles(9,7,10,10)).toThrow(/columns|pixel/i);
  const tiles = gridTiles(11,12,10,10);
  expect(tiles.length).toBe(100);
  expect(tiles.every(t=>t.width>0 && t.height>0)).toBe(true);
  expect(tiles.reduce((sum,t)=>sum+t.width*t.height,0)).toBe(132);
});
