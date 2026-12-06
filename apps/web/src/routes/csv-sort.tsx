import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/csv-sort")({
  component: () => (
    <ToolPage id="csv-sort">
      <TextTool id="csv-sort" />
    </ToolPage>
  ),
});
