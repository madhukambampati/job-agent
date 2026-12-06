import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/binary-to-text")({
  component: () => (
    <ToolPage id="binary-to-text">
      <TextTool id="binary-to-text" />
    </ToolPage>
  ),
});
