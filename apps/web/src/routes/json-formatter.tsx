import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/json-formatter")({
  component: () => (
    <ToolPage id="json-formatter">
      <TextTool id="json-formatter" />
    </ToolPage>
  ),
});
