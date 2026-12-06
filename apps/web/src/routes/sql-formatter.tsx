import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/sql-formatter")({
  component: () => (
    <ToolPage id="sql-formatter">
      <TextTool id="sql-formatter" />
    </ToolPage>
  ),
});
