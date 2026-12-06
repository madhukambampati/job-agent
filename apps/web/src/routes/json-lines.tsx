import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/json-lines")({
  component: () => (
    <ToolPage id="json-lines">
      <TextTool id="json-lines" />
    </ToolPage>
  ),
});
