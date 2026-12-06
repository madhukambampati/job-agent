import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/strip-html-tags")({
  component: () => (
    <ToolPage id="strip-html-tags">
      <TextTool id="strip-html-tags" />
    </ToolPage>
  ),
});
