import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/css-minifier")({
  component: () => (
    <ToolPage id="css-minifier">
      <TextTool id="css-minifier" />
    </ToolPage>
  ),
});
