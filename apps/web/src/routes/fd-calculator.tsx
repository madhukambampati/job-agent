import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/fd-calculator")({
  component: () => (
    <ToolPage id="fd-calculator">
      <TextTool id="fd-calculator" />
    </ToolPage>
  ),
});
