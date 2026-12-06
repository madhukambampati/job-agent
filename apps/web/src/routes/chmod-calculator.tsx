import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/chmod-calculator")({
  component: () => (
    <ToolPage id="chmod-calculator">
      <TextTool id="chmod-calculator" />
    </ToolPage>
  ),
});
