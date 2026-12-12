import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { groupFiles, identifyFile } from "./smart-files";

test("file discovery uses signatures over forged image names and MIME declarations", async () => {
  const bytes = await readFile(new URL("../../../../modules/image-tools/test/fixtures/photo.jpg", import.meta.url));
  const image = await identifyFile(new File([new Uint8Array(bytes)], "pretend.pdf", { type: "application/pdf", lastModified: 1000 }));
  expect([image.group, image.format, image.file.type, image.mismatch]).toEqual(["image", "JPEG", "image/jpeg", true]);
  expect(new Uint8Array(await image.file.arrayBuffer())).toEqual(new Uint8Array(bytes));
  expect(image.file.lastModified).toBe(1000);
  const text = await identifyFile(new File(['{"safe":"text"}'], "pretend.png", { type: "image/png" }));
  expect([text.group, text.file.type, text.mismatch]).toEqual(["text", "text/plain", true]);
});

test("file discovery recognizes real PDF, video, audio and archive headers", async () => {
  const cases = [
    [new File(["%PDF-1.7\n"], "document.pdf"), "pdf"],
    [new File([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x80])], "video.webm", { type: "video/webm" }), "video"],
    [new File(["RIFF1234WAVEfmt "], "sound.wav"), "audio"],
    [new File([new Uint8Array([0x50, 0x4b, 3, 4])], "archive.zip"), "archive"],
  ] as const;
  for (const [file, group] of cases) expect((await identifyFile(file)).group).toBe(group);
});

test("empty, oversized and unreadable discovery files fail without reading large contents", async () => {
  expect((await identifyFile(new File([], "empty.pdf"))).issue).toBe("empty");
  const large = new File(["x"], "large.mp4"); Object.defineProperty(large, "size", { value: 1_000_000_001 });
  expect((await identifyFile(large)).issue).toBe("large");
  const unreadable = new File(["x"], "lost.txt"); unreadable.slice = () => { throw new Error("unavailable"); };
  expect((await identifyFile(unreadable)).issue).toBe("unreadable");
});

test("mixed files remain in separate groups with every original byte preserved", async () => {
  const files = await Promise.all([new File(["%PDF-1.7\n"], "one.pdf"), new File(["RIFF1234WAVEfmt "], "two.wav"), new File(["%PDF-1.7\n"], "three.pdf")].map(identifyFile));
  const groups = groupFiles(files);
  expect(groups.map(([kind, items]) => [kind, items.map(i => i.file.name)])).toEqual([["pdf", ["one.pdf", "three.pdf"]], ["audio", ["two.wav"]]]);
  expect(groups.flatMap(([, items]) => items).length).toBe(files.length);
});

test("structured-data actions require parsed content rather than a filename alone", async () => {
  expect((await identifyFile(new File(['[{"name":"Synthetic"}]'], "data.json"))).dataFormat).toBe("json-array");
  expect((await identifyFile(new File(['{"name":"Synthetic"}'], "data.txt"))).dataFormat).toBe("json");
  expect((await identifyFile(new File(['{"broken":'], "data.json"))).dataFormat).toBeUndefined();
  expect((await identifyFile(new File(['name,number\nSynthetic,42'], "data.csv"))).dataFormat).toBe("csv");
  expect((await identifyFile(new File(['name,number\n"unclosed,42'], "data.csv"))).dataFormat).toBeUndefined();
});
