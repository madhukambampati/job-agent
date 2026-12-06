import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/filter-lines")({
  component: () => (
    <ToolPage id="filter-lines">
      <TextTool id="filter-lines" />
    </ToolPage>
  ),
});
