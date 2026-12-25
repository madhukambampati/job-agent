import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/break-even-calculator")({
  component: () => (
    <ToolPage id="break-even-calculator">
      <TextTool id="break-even-calculator" />
    </ToolPage>
  ),
});
