import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/base64-encode")({
  component: () => (
    <ToolPage id="base64-encode">
      <TextTool id="base64-encode" />
    </ToolPage>
  ),
});
