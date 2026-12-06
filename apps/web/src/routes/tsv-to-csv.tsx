import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/tsv-to-csv")({
  component: () => (
    <ToolPage id="tsv-to-csv">
      <TextTool id="tsv-to-csv" />
    </ToolPage>
  ),
});
