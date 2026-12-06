import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/base64")({
  component: () => (
    <ToolPage id="base64">
      <TextTool id="base64" />
    </ToolPage>
  ),
});
