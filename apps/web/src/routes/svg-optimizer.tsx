import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/svg-optimizer")({
  component: () => <ToolPage id="svg-optimizer"><TextTool id="svg-optimizer" /></ToolPage>,
});
