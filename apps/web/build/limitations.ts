import path from "node:path";
import ts from "typescript";
import { runnerImport, type Plugin } from "vite";

const ID = "virtual:tool-limitations", RESOLVED = "\0" + ID, WORDS = "virtual:tool-keywords";
/** Registry fields that no page shows, that only the tool page shows, or (keywords) that only search reads. */
const LATER = new Set(["keywords", "processing", "limits", "knownLimitations", "dependencies", "browserRequirements"]);

/** Empties those fields in a tool list's source. */
export function withoutDetails(code: string, file = "index.ts"): string {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true), cuts: [number, number][] = [];
  const visit = (n: ts.Node): void => {
    if (ts.isPropertyAssignment(n) && ts.isIdentifier(n.name) && LATER.has(n.name.text)) { cuts.push([n.initializer.getStart(source), n.initializer.end]); return; }
    if (ts.isShorthandPropertyAssignment(n) && LATER.has(n.name.text)) { cuts.push([n.end, n.end]); return; }
    ts.forEachChild(n, visit);
  };
  visit(source);
  return cuts.reverse().reduce((s, [a, b]) => s.slice(0, a) + (a === b ? ": []" : "[]") + s.slice(b), code);
}

/**
 * Keeps each tool's limitations out of the first download. They load with the tool page,
 * from `virtual:tool-limitations`, a map from tool id to its list. Search words load the same way,
 * right after the first page shows, from `virtual:tool-keywords`.
 */
export function toolLimitations(root: string): Plugin {
  return {
    name: "tool-limitations",
    enforce: "pre",
    resolveId: id => id === ID ? RESOLVED : id === WORDS ? "\0" + WORDS : null,
    async load(id) {
      if (id !== RESOLVED && id !== "\0" + WORDS) return null;
      const { module } = await runnerImport<{ registry: { id: string; knownLimitations: string[]; keywords: string[] }[] }>(path.join(root, "src/lib/registry.ts"), { configFile: false, root });
      return `export default ${JSON.stringify(Object.fromEntries(module.registry.map(t => [t.id, id === RESOLVED ? t.knownLimitations : t.keywords])))}`;
    },
    transform(code, id) {
      if (!/[\\/](modules[\\/][^\\/]+[\\/]src[\\/](index|more-tools|meta)|src[\\/]lib[\\/]registry)\.ts$/.test(id)) return null;
      return { code: withoutDetails(code, id), map: null };
    },
  };
}
