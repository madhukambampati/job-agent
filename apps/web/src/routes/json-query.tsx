import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/json-query")({
  component: () => (
    <ToolPage id="json-query">
      <TextTool id="json-query" />
    </ToolPage>
  ),
});
