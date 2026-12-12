import { deflateSync, inflateSync } from "node:zlib";
import { expect, test } from "vitest";
import { be32, concat, u32be } from "../src/engine/bytes";
import { pngChunk } from "../src/engine/strip";
import { readStraightPng, writeStraightPng } from "../src/engine/straight-png";

function fixture(raw: number[]) {
  return concat([new Uint8Array([137,80,78,71,13,10,26,10]),
    pngChunk("IHDR", concat([be32(2),be32(1),new Uint8Array([8,6,0,0,0])])),
    pngChunk("IDAT", deflateSync(new Uint8Array(raw))),pngChunk("IEND",new Uint8Array())]);
}
test.each([0,1,2,3,4])("preserve low alpha and RGB with PNG filter %i", async filter => {
  const p = [201,15,37,2], q = [41,101,223,128];
  const b = fixture([filter,...p,...q.map((v,j)=>v-(filter===3?p[j]>>1:filter===1||filter===4?p[j]:0))]);
  const img = await readStraightPng(b);
  expect(Array.from(img!.data)).toEqual([...p,...q]);
  const saved = new Uint8Array(await (await writeStraightPng(img!,null)).arrayBuffer());
  expect(Array.from(inflateSync(saved.subarray(41,41+u32be(saved,33)!)))).toEqual([0,...p,...q]);
});
test("bad filter, crc and inflated length reject the precision path",async()=>{
  const b=fixture(Array(9).fill(0)); b[31]^=1;
  for(const input of [b,fixture(Array(9).fill(5)),fixture(Array(8).fill(0)),fixture(Array(50000).fill(0))]) expect(await readStraightPng(input)).toBeNull();
});
