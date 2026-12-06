import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/csv-columns")({
  component: () => (
    <ToolPage id="csv-columns">
      <TextTool id="csv-columns" />
    </ToolPage>
  ),
});
