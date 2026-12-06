import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/fancy-text")({
  component: () => (
    <ToolPage id="fancy-text">
      <TextTool id="fancy-text" />
    </ToolPage>
  ),
});
