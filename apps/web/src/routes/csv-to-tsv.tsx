import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/csv-to-tsv")({
  component: () => (
    <ToolPage id="csv-to-tsv">
      <TextTool id="csv-to-tsv" />
    </ToolPage>
  ),
});
