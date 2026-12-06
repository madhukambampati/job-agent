import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/json-escape")({
  component: () => (
    <ToolPage id="json-escape">
      <TextTool id="json-escape" />
    </ToolPage>
  ),
});
