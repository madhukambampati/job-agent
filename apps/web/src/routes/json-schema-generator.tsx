import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/json-schema-generator")({
  component: () => (
    <ToolPage id="json-schema-generator">
      <TextTool id="json-schema-generator" />
    </ToolPage>
  ),
});
