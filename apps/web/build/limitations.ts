import path from "node:path";
import ts from "typescript";
import { runnerImport, type Plugin } from "vite";

const ID = "virtual:tool-limitations", RESOLVED = "\0" + ID;
/** Registry fields that no page shows, or that only the tool page shows. */
const LATER = new Set(["processing", "limits", "knownLimitations", "dependencies", "browserRequirements"]);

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
 * from `virtual:tool-limitations`, a map from tool id to its list.
 */
export function toolLimitations(root: string): Plugin {
  return {
    name: "tool-limitations",
    enforce: "pre",
    resolveId: id => id === ID ? RESOLVED : null,
    async load(id) {
      if (id !== RESOLVED) return null;
      const { module } = await runnerImport<{ registry: { id: string; knownLimitations: string[] }[] }>(path.join(root, "src/lib/registry.ts"), { configFile: false, root });
      return `export default ${JSON.stringify(Object.fromEntries(module.registry.map(t => [t.id, t.knownLimitations])))}`;
    },
    transform(code, id) {
      if (!/[\\/](modules[\\/][^\\/]+[\\/]src[\\/](index|more-tools|meta)|src[\\/]lib[\\/]registry)\.ts$/.test(id)) return null;
      return { code: withoutDetails(code, id), map: null };
    },
  };
}
