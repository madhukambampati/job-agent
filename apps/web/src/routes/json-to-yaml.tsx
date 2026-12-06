import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/json-to-yaml")({
  component: () => (
    <ToolPage id="json-to-yaml">
      <TextTool id="json-to-yaml" />
    </ToolPage>
  ),
});
