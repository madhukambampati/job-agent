import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/env-to-json")({
  component: () => (
    <ToolPage id="env-to-json">
      <TextTool id="env-to-json" />
    </ToolPage>
  ),
});
