import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/random-line-picker")({
  component: () => (
    <ToolPage id="random-line-picker">
      <TextTool id="random-line-picker" />
    </ToolPage>
  ),
});
