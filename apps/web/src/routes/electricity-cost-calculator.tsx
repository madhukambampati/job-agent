import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/electricity-cost-calculator")({
  component: () => (
    <ToolPage id="electricity-cost-calculator">
      <TextTool id="electricity-cost-calculator" />
    </ToolPage>
  ),
});
