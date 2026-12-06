import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/aspect-ratio-calculator")({
  component: () => (
    <ToolPage id="aspect-ratio-calculator">
      <TextTool id="aspect-ratio-calculator" />
    </ToolPage>
  ),
});
