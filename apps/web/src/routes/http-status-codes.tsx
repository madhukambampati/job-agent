import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/http-status-codes")({
  component: () => (
    <ToolPage id="http-status-codes">
      <TextTool id="http-status-codes" />
    </ToolPage>
  ),
});
