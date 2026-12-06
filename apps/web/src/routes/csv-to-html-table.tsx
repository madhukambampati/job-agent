import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/csv-to-html-table")({
  component: () => (
    <ToolPage id="csv-to-html-table">
      <TextTool id="csv-to-html-table" />
    </ToolPage>
  ),
});
