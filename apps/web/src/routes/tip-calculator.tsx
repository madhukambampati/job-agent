import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/tip-calculator")({
  component: () => (
    <ToolPage id="tip-calculator">
      <TextTool id="tip-calculator" />
    </ToolPage>
  ),
});
