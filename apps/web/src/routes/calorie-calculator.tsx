import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/calorie-calculator")({
  component: () => (
    <ToolPage id="calorie-calculator">
      <TextTool id="calorie-calculator" />
    </ToolPage>
  ),
});
