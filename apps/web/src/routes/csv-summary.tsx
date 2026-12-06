import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/csv-summary")({
  component: () => (
    <ToolPage id="csv-summary">
      <TextTool id="csv-summary" />
    </ToolPage>
  ),
});
