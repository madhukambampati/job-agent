import { expect, it } from "vitest";
import { describe as about, payload } from "../src/qr/payload";
import { score } from "../src/typing/engine";

it("writes Wi-Fi, contact and UPI codes with escaping", () => {
  expect(payload("wifi", { name: 'My;Net"', pass: "pa:ss,word" }).text).toBe('WIFI:T:WPA;S:My\\;Net\\";P:pa\\:ss\\,word;;');
  expect(payload("wifi", { name: "Open", type: "nopass", hidden: "1" }).text).toBe("WIFI:T:nopass;S:Open;H:true;;");
  expect(payload("wifi", { name: "A", pass: "short" }).error).toBeTruthy();
  expect(payload("contact", { first: "Asha", last: "Rao; Jr", phone: "+91 1" }).text).toContain("N:Rao\\; Jr;Asha;;;\r\nFN:Asha Rao\\; Jr\r\nTEL;TYPE=CELL:+91 1\r\n");
  expect(payload("upi", { id: "shop@bank", payee: "A & B", amount: "99.5" }).text).toBe("upi://pay?pa=shop@bank&pn=A%20%26%20B&am=99.50&cu=INR");
  expect(payload("upi", { id: "wrong", payee: "x" }).error).toBeTruthy();
  expect(payload("upi", { id: "a1@bank", payee: "x", amount: "0" }).error).toBeTruthy();
});
it("describes scanned text and links only the web", () => {
  expect(about("https://example.com/a")).toMatchObject({ kind: "Web link", host: "example.com" });
  expect(about("javascript:alert(1)")).toEqual({ kind: "Text" });
  expect(about("upi://pay?pa=a@b")).toEqual({ kind: "UPI payment" });
});
it("scores typing by position", () => {
  expect(score("hello world", "hello worlx", 60000)).toMatchObject({ done: true, wpm: 2, accuracy: 91 });
  expect(score("abc", "", 0)).toMatchObject({ done: false, wpm: 0, accuracy: 100 });
});
