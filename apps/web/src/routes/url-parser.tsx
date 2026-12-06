import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/url-parser")({
  component: () => (
    <ToolPage id="url-parser">
      <TextTool id="url-parser" />
    </ToolPage>
  ),
});
