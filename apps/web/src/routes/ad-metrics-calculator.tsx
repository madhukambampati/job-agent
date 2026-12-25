import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/ad-metrics-calculator")({
  component: () => (
    <ToolPage id="ad-metrics-calculator">
      <TextTool id="ad-metrics-calculator" />
    </ToolPage>
  ),
});
