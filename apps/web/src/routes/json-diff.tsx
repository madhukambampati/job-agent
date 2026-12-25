import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/json-diff")({
  component: () => (
    <ToolPage id="json-diff">
      <TextTool id="json-diff" />
    </ToolPage>
  ),
});
