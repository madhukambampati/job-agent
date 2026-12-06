import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/csv-remove-duplicates")({
  component: () => (
    <ToolPage id="csv-remove-duplicates">
      <TextTool id="csv-remove-duplicates" />
    </ToolPage>
  ),
});
