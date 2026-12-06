import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/smart-quotes")({
  component: () => (
    <ToolPage id="smart-quotes">
      <TextTool id="smart-quotes" />
    </ToolPage>
  ),
});
