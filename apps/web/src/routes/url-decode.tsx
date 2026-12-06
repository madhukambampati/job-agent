import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/url-decode")({
  component: () => (
    <ToolPage id="url-decode">
      <TextTool id="url-decode" />
    </ToolPage>
  ),
});
