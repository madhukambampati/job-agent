import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/html-table-to-csv")({
  component: () => (
    <ToolPage id="html-table-to-csv">
      <TextTool id="html-table-to-csv" />
    </ToolPage>
  ),
});
