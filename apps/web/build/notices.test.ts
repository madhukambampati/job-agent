import path from "node:path";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { licenseAllowed, packageDirOf, readPackage, renderNotices } from "./notices";

describe("third-party licences", () => {
  it("finds the package behind a module id, scoped or not, through pnpm's layout", () => {
    expect(packageDirOf("/r/node_modules/.pnpm/react@19.3.1/node_modules/react/cjs/react.js")).toBe("/r/node_modules/.pnpm/react@19.3.1/node_modules/react");
    expect(packageDirOf("/r/node_modules/@fontsource-variable/noto-sans-arabic/files/x.woff2?url")).toBe("/r/node_modules/@fontsource-variable/noto-sans-arabic");
    expect(packageDirOf("\0/r/node_modules/a/index.js")).toBe("/r/node_modules/a");
    expect(packageDirOf("/r/modules/pdf-tools/src/index.ts")).toBeUndefined();
  });

  it("allows permissive licences, and copyleft ones only for the named packages", () => {
    expect(licenseAllowed("react", "MIT")).toBe(true);
    expect(licenseAllowed("pako", "(MIT AND Zlib)")).toBe(true);
    expect(licenseAllowed("libheif-js", "LGPL-3.0")).toBe(true);
    expect(licenseAllowed("other-heif", "LGPL-3.0")).toBe(false);
    expect(licenseAllowed("mediabunny", "MPL-2.0")).toBe(true);
    expect(licenseAllowed("@mediabunny/mp3-encoder", "MPL-2.0")).toBe(true);
    expect(licenseAllowed("pyodide", "MPL-2.0")).toBe(true);
    expect(licenseAllowed("pyodide-other", "MPL-2.0")).toBe(false);
    expect(licenseAllowed("@fontsource-variable/noto-sans-telugu", "OFL-1.1")).toBe(true);
    expect(licenseAllowed("some-lib", "GPL-3.0")).toBe(false);
    expect(licenseAllowed("some-lib", "AGPL-3.0")).toBe(false);
    expect(licenseAllowed("some-lib", "UNKNOWN")).toBe(false);
  });

  it("reads a real package's licence text", () => {
    const dir = path.dirname(createRequire(import.meta.url).resolve("react/package.json"));
    const p = readPackage(dir);
    expect(p).toMatchObject({ name: "react", license: "MIT" });
    expect(p.texts[0]!.text).toMatch(/Permission is hereby granted/);
    const out = renderNotices([p]);
    expect(out).toContain(`react ${p.version} (MIT)`);
  });

  it("fails a distribution with a missing, empty or notice-only licence", () => {
    for (const texts of [[], [{ file: "LICENSE", text: " " }], [{file: "NOTICE", text: "x".repeat(300)}]]) {
      expect(() => renderNotices([{ name: "bare", version: "1.0.0", license: "MIT", texts }])).toThrow(/Missing licence text/);
    }
  });
});
