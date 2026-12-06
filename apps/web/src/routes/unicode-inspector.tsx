import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/unicode-inspector")({
  component: () => (
    <ToolPage id="unicode-inspector">
      <TextTool id="unicode-inspector" />
    </ToolPage>
  ),
});
