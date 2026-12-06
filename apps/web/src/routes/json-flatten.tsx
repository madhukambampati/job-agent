import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/json-flatten")({
  component: () => (
    <ToolPage id="json-flatten">
      <TextTool id="json-flatten" />
    </ToolPage>
  ),
});
