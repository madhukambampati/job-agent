import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/day-of-week-calculator")({
  component: () => (
    <ToolPage id="day-of-week-calculator">
      <TextTool id="day-of-week-calculator" />
    </ToolPage>
  ),
});
