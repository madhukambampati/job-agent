import { expect, test } from "vitest";
import { recordingName } from "../src/record/filename";

test("all recording formats use local date and wall time", () => {
  const at = new Date(2026, 11, 28, 3, 4, 56);
  expect(recordingName("voice", at, "webm")).toBe("voice-2026-12-28-03-04-56.webm");
  expect(recordingName("voice", at, "wav")).toBe("voice-2026-12-28-03-04-56.wav");
  expect(recordingName("recording", at, "mp4")).toBe("recording-2026-12-28-03-04-56.mp4");
});
