import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/text-to-binary")({
  component: () => (
    <ToolPage id="text-to-binary">
      <TextTool id="text-to-binary" />
    </ToolPage>
  ),
});
