import { uniqueNames } from "./names";

export const defaults = { prefix: "", suffix: "", find: "", replace: "", base: "", numbered: false, start: "1", digits: "3" };
export type Rules = typeof defaults;

function safeName(value: string): string {
  const name = value.normalize("NFC").replace(/[\p{Cc}\p{Bidi_Control}<>:"/\\|?*]/gu, "_").trim().replace(/[. ]+$/, "") || "file";
  return /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)|^__proto__$/i.test(name) ? "_" + name : name;
}

export function rename(names: string[], rules: Rules): string[] {
  if (rules.numbered && !/^\d{1,7}$/.test(rules.start)) throw new Error("Start with a whole number from 0 to 9999999.");
  const result = uniqueNames(names.map((name, i) => {
    const dot = name.lastIndexOf(".");
    const ext = dot > 0 ? name.slice(dot) : "";
    const original = dot > 0 ? name.slice(0, dot) : name;
    const stem = rules.base || (rules.find ? original.split(rules.find).join(rules.replace) : original);
    const number = rules.numbered ? "-" + String(Number(rules.start) + i).padStart(Number(rules.digits), "0") : "";
    return safeName(rules.prefix + (stem || "file") + rules.suffix + number + ext);
  }));
  const encoder = new TextEncoder();
  if (result.some(name => encoder.encode(name).length > 240)) throw new Error("A proposed name is too long. Shorten the name, prefix or suffix.");
  return result;
}
