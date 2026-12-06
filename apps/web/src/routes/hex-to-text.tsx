import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/hex-to-text")({
  component: () => (
    <ToolPage id="hex-to-text">
      <TextTool id="hex-to-text" />
    </ToolPage>
  ),
});
