import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/remove-duplicate-lines")({
  component: () => (
    <ToolPage id="remove-duplicate-lines">
      <TextTool id="remove-duplicate-lines" />
    </ToolPage>
  ),
});
