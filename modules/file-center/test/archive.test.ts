import { expect, it } from "vitest";
import { baseName, isLocked, lockFile, unlockFile } from "../src/archive/engine";
it("locks and unlocks a file, keeping its name", async () => {
  const b = new Uint8Array([1, 2, 3]), l = await lockFile("ఫోటో.jpg", b, "correct horse");
  expect(isLocked(l)).toBe(true); expect(await unlockFile(l, "correct horse")).toEqual({ name: "ఫోటో.jpg", bytes: b });
  await expect(unlockFile(l, "wrong horse")).rejects.toThrow(/Wrong/);
  l[l.length - 1]! ^= 1; await expect(unlockFile(l, "correct horse")).rejects.toThrow(/Wrong/);
  await expect(lockFile("a", b, "short")).rejects.toThrow(/8/); await expect(unlockFile(b, "x")).rejects.toThrow(/wasn't/);
});
it("strips paths", () => { expect(baseName("../../etc/a.txt")).toBe("a.txt"); expect(baseName("..")).toBe("file"); expect(baseName("C:\\x\\b?.txt")).toBe("b_.txt"); });
