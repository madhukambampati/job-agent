import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/utm-builder")({
  component: () => (
    <ToolPage id="utm-builder">
      <TextTool id="utm-builder" />
    </ToolPage>
  ),
});
