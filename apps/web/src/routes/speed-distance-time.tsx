import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/speed-distance-time")({
  component: () => (
    <ToolPage id="speed-distance-time">
      <TextTool id="speed-distance-time" />
    </ToolPage>
  ),
});
