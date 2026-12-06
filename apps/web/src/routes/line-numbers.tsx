import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/line-numbers")({
  component: () => (
    <ToolPage id="line-numbers">
      <TextTool id="line-numbers" />
    </ToolPage>
  ),
});
