import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/yaml-to-json")({
  component: () => (
    <ToolPage id="yaml-to-json">
      <TextTool id="yaml-to-json" />
    </ToolPage>
  ),
});
