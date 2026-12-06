import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/base64-decode")({
  component: () => (
    <ToolPage id="base64-decode">
      <TextTool id="base64-decode" />
    </ToolPage>
  ),
});
