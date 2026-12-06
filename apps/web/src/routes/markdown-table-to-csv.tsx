import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/markdown-table-to-csv")({
  component: () => (
    <ToolPage id="markdown-table-to-csv">
      <TextTool id="markdown-table-to-csv" />
    </ToolPage>
  ),
});
