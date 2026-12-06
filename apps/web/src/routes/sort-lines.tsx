import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/sort-lines")({
  component: () => (
    <ToolPage id="sort-lines">
      <TextTool id="sort-lines" />
    </ToolPage>
  ),
});
