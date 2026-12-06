import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/list-compare")({
  component: () => (
    <ToolPage id="list-compare">
      <TextTool id="list-compare" />
    </ToolPage>
  ),
});
