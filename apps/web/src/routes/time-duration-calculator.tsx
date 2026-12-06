import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/time-duration-calculator")({
  component: () => (
    <ToolPage id="time-duration-calculator">
      <TextTool id="time-duration-calculator" />
    </ToolPage>
  ),
});
