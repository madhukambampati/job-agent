import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/css-formatter")({
  component: () => (
    <ToolPage id="css-formatter">
      <TextTool id="css-formatter" />
    </ToolPage>
  ),
});
