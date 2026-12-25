import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/html-to-markdown")({
  component: () => (
    <ToolPage id="html-to-markdown">
      <TextTool id="html-to-markdown" />
    </ToolPage>
  ),
});
