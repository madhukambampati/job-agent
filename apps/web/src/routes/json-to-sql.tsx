import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/json-to-sql")({
  component: () => (
    <ToolPage id="json-to-sql">
      <TextTool id="json-to-sql" />
    </ToolPage>
  ),
});
