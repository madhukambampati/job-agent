import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/remove-line-breaks")({
  component: () => (
    <ToolPage id="remove-line-breaks">
      <TextTool id="remove-line-breaks" />
    </ToolPage>
  ),
});
