import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/html-entities")({
  component: () => (
    <ToolPage id="html-entities">
      <TextTool id="html-entities" />
    </ToolPage>
  ),
});
