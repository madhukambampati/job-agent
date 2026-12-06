/** The tool list in docs/platform/MCP_TOOLS.md, generated from the catalogue (a test keeps them in step). */
import { allTools, GROUPS } from "./catalog";

export function toolsMarkdown(): string {
  const tools = allTools();
  const out = [
    "# MCP tools",
    "",
    `Generated from \`apps/mcp-server/src/catalog.ts\` by \`bun scripts/tools-md.ts\`; do not edit by hand. ${tools.length} tools.`,
    "Tools marked **writes** can create new files (never replacing one unless `overwrite` is true); the rest only read.",
    "",
  ];
  for (const g of GROUPS) {
    const list = tools.filter((t) => t.group === g);
    if (!list.length) continue;
    out.push(`## ${g[0]!.toUpperCase()}${g.slice(1)} (${list.length})`, "", "| Tool | Name | Arguments |", "| --- | --- | --- |");
    for (const t of list) {
      const req = new Set(t.inputSchema.required ?? []);
      const args = Object.keys(t.inputSchema.properties).map((k) => (req.has(k) ? `**${k}**` : k)).join(", ");
      out.push(`| \`${t.name}\`${t.readOnly ? "" : " (writes)"} | ${t.title} | ${args || "none"} |`);
    }
    out.push("");
  }
  return out.join("\n");
}
