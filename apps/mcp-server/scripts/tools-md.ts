import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { toolsMarkdown } from "../src/docs";

writeFileSync(join(import.meta.dir, "../../../docs/platform/MCP_TOOLS.md"), toolsMarkdown());
