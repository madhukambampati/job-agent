import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/csv-to-json")({
  component: () => (
    <ToolPage id="csv-to-json">
      <TextTool id="csv-to-json" />
    </ToolPage>
  ),
});
