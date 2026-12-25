import { describe, expect, it } from "vitest";
import { chatHtml, maskNumbers, readChat } from "../src/engine/chat";

const android = `25/12/2026, 21:41 - Messages are end-to-end encrypted.
25/12/2026, 21:42 - Asha: Hello <b>
second line
25/12/2026, 9:05 pm - Ravi Kumar: IMG-20261225-WA0001.jpg (file attached)
Look: here
26/12/2026, 08:00 - +91 98765 43210: note: 10.30 ok?`;

describe("exported chats", () => {
  it("reads the Android form, with lines that continue and photos", () => {
    const c = readChat(android);
    expect(c.map(m => [m.who, m.text, m.files])).toEqual([
      ["", "Messages are end-to-end encrypted.", []], ["Asha", "Hello <b>\nsecond line", []],
      ["Ravi Kumar", "Look: here", ["IMG-20261225-WA0001.jpg"]], ["+91 98765 43210", "note: 10.30 ok?", []]]);
    expect(c[2]!.at).toEqual(new Date(2026, 11, 25, 21, 5));
  });
  it("reads the iPhone form", () => {
    const c = readChat("[12/25/26, 9:41:05\u202fPM] Asha: \u200e<attached: 0001-PHOTO.jpg>\r\n\u200e[1/2/27, 12:00:00 AM] Ravi: hi");
    expect(c[0]).toMatchObject({ who: "Asha", text: "", files: ["0001-PHOTO.jpg"], at: new Date(2026, 11, 25, 21, 41, 5) });
    expect(c[1]!.at).toEqual(new Date(2027, 0, 2, 0, 0, 0));
  });
  it("uses day first when the dates don't say, unless told", () => {
    expect(readChat("03/04/2026, 10:00 - A: x")[0]!.at.getMonth()).toBe(3);
    expect(readChat("03/04/2026, 10:00 - A: x", "mdy")[0]!.at.getMonth()).toBe(2);
    expect(readChat("2026-04-03, 10:00 - A: x")[0]!.at.getDate()).toBe(3);
  });
  it("refuses other text", () => { expect(() => readChat("just a note\n12 eggs")).toThrow(/No messages/); });
  it("escapes, filters and hides numbers", () => {
    const r = chatHtml(readChat(android), { me: "Asha", title: "T & U", from: "2026-12-25", to: "2026-12-25", hideNumbers: true, pictures: new Set(), locale: "en" });
    expect(r).toMatchObject({ count: 3, missing: 1 });
    expect(r.html).toContain("Hello &lt;b&gt;<br>second line");
    expect(r.html).toContain("T &amp; U");
    expect(maskNumbers("call +91 98765 43210 at 10.30")).toBe("call ••••••10 at 10.30");
  });
});
