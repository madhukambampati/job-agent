import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/ratio-calculator")({
  component: () => (
    <ToolPage id="ratio-calculator">
      <TextTool id="ratio-calculator" />
    </ToolPage>
  ),
});
