import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/csv-to-markdown")({
  component: () => (
    <ToolPage id="csv-to-markdown">
      <TextTool id="csv-to-markdown" />
    </ToolPage>
  ),
});
