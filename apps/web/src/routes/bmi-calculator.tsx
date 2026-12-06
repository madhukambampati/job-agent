import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/bmi-calculator")({
  component: () => (
    <ToolPage id="bmi-calculator">
      <TextTool id="bmi-calculator" />
    </ToolPage>
  ),
});
