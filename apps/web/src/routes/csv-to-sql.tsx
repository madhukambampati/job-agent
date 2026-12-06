import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/csv-to-sql")({
  component: () => (
    <ToolPage id="csv-to-sql">
      <TextTool id="csv-to-sql" />
    </ToolPage>
  ),
});
