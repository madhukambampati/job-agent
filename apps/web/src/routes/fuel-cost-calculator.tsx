import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/fuel-cost-calculator")({
  component: () => (
    <ToolPage id="fuel-cost-calculator">
      <TextTool id="fuel-cost-calculator" />
    </ToolPage>
  ),
});
