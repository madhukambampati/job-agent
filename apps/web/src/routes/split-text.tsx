import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/split-text")({
  component: () => (
    <ToolPage id="split-text">
      <TextTool id="split-text" />
    </ToolPage>
  ),
});
