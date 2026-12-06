import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/subnet-calculator")({
  component: () => (
    <ToolPage id="subnet-calculator">
      <TextTool id="subnet-calculator" />
    </ToolPage>
  ),
});
