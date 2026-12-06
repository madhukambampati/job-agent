import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/upside-down-text")({
  component: () => (
    <ToolPage id="upside-down-text">
      <TextTool id="upside-down-text" />
    </ToolPage>
  ),
});
