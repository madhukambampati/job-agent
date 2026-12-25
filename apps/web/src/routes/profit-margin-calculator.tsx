import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/profit-margin-calculator")({
  component: () => (
    <ToolPage id="profit-margin-calculator">
      <TextTool id="profit-margin-calculator" />
    </ToolPage>
  ),
});
