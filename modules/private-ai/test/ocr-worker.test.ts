import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

const source = readFileSync(new URL("../src/ocr.worker.js", import.meta.url), "utf8");
const origin = "https://local.test";
const url = `blob:${origin}/1fe32989-a63c-40d6-8473-cb7ebefbb905`;
const load = (corePath: string) => ({ action: "load", payload: { options: { corePath } } });

function bootstrap() {
  const addEventListener = vi.fn();
  const dispatchEvent = vi.fn();
  const importScripts = vi.fn();
  runInNewContext(source, {
    self: { location: { origin }, addEventListener, dispatchEvent },
    importScripts, MessageEvent,
  });
  expect(addEventListener).toHaveBeenCalledWith("message", expect.any(Function), { once: true });
  return { receive: addEventListener.mock.calls[0]![1] as (event: { data: unknown }) => void, dispatchEvent, importScripts };
}

it("imports the local engine before passing the first load request on to Tesseract", () => {
  const { receive, importScripts, dispatchEvent } = bootstrap();
  const data = load(url);
  receive({ data });
  expect(importScripts).toHaveBeenCalledExactlyOnceWith(url);
  expect(importScripts).toHaveBeenCalledBefore(dispatchEvent);
  expect(dispatchEvent).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ type: "message", data }));
});

it("rejects malformed or external engine addresses and unexpected initial actions", () => {
  const { receive, importScripts, dispatchEvent } = bootstrap();
  for (const data of [
    null, { ...load(url), action: "recognize" }, load(origin + "/script.js"),
    load(url.replace(origin, origin + ".example")), load(url + "/other"), load(url + "?extra"),
  ]) {
    expect(() => receive({ data })).toThrow("Invalid local OCR engine");
  }
  expect(importScripts).not.toHaveBeenCalled();
  expect(dispatchEvent).not.toHaveBeenCalled();
});
