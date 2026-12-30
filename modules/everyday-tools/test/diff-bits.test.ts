import { expect, it } from "vitest";
import { diffLines, type DiffOp } from "../src/text/engine";

// Independent scalar reference. Preserve the original prefix/suffix trimming
// and add-before-delete tie break, even with ambiguous repeated line matches.
function reference(a: string[], b: string[]) {
  const out: DiffOp[] = [];
  let i = 0, j = 0, n = a.length, m = b.length;
  while (i < n && j < m && a[i] === b[j]) {
    out.push({ op: "same", text: a[i++] }); j++;
  }
  while (n > i && m > j && a[n - 1] === b[m - 1]) { n--; m--; }
  const score = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let x = n - 1; x >= i; x--) for (let y = m - 1; y >= j; y--) {
    score[x][y] = a[x] === b[y] ? 1 + score[x + 1][y + 1] : Math.max(score[x + 1][y], score[x][y + 1]);
  }
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { out.push({ op: "same", text: a[i++] }); j++; }
    else if (j < m && (i === n || score[i][j + 1] >= score[i + 1][j])) out.push({ op: "add", text: b[j++] });
    else out.push({ op: "del", text: a[i++] });
  }
  return out.concat(a.slice(n).map(text => ({ op: "same", text })));
}

it("matches every scalar decision across word boundaries and ties", () => {
  let seed = 1009;
  const values = ["", "a", "b", "a", " ", "नमस्ते", "✋🏽"];
  const sample = (size: number) => Array.from({ length: size }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return values[seed % values.length];
  });
  for (const n of [1, 2, 31, 32, 33, 64, 131]) {
    for (const m of [1, 31, 32, 33, 63, 64, 65, 127, 193]) {
      const a = sample(n), b = sample(m);
      expect(diffLines(a.join("\r\n"), b.join("\n"))).toEqual(reference(a, b));
    }
  }
});

it("handles whole-word runs of carry bits and ignored differences", () => {
  const a = ["first", ...Array(96).fill("same"), "last"];
  const b = ["top", ...Array(128).fill("same"), "bottom"];
  expect(diffLines(a.join("\n").toUpperCase(), b.join("\n"), { ignoreCase: true }).map(x => x.op))
    .toEqual(reference(a, b).map(x => x.op));
});
