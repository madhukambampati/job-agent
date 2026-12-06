import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/fraction-calculator")({
  component: () => (
    <ToolPage id="fraction-calculator">
      <TextTool id="fraction-calculator" />
    </ToolPage>
  ),
});
