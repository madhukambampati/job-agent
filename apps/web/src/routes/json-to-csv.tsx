import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/json-to-csv")({
  component: () => (
    <ToolPage id="json-to-csv">
      <TextTool id="json-to-csv" />
    </ToolPage>
  ),
});
