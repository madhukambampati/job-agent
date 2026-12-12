import { expect, test } from "vitest";
import { cite } from "../src/engine";
test("block invalid dates while allowing unknown dates and leap days",()=>{
  const base={type:"website",title:"Example", authors:[]} as const;
  for (const variant of [{year:"-1"}, {month:"13"}, {year:"2025",month:"2",day:"29"}]){
    expect(cite({...base,authors:[],...variant},"apa")).toMatchObject({text:"",error:expect.any(String)});
  }
  expect(cite({...base,authors:[]},"apa").error).toBeUndefined();
  expect(cite({...base,authors:[],year:"2024",month:"2",day:"29"},"mla").error).toBeUndefined();
});
