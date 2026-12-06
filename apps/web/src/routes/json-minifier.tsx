import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/json-minifier")({
  component: () => (
    <ToolPage id="json-minifier">
      <TextTool id="json-minifier" />
    </ToolPage>
  ),
});
