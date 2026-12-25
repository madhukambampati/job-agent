import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/inflation-calculator")({
  component: () => (
    <ToolPage id="inflation-calculator">
      <TextTool id="inflation-calculator" />
    </ToolPage>
  ),
});
