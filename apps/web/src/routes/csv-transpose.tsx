import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/csv-transpose")({
  component: () => (
    <ToolPage id="csv-transpose">
      <TextTool id="csv-transpose" />
    </ToolPage>
  ),
});
