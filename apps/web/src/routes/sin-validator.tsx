import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/sin-validator")({
  component: () => (
    <ToolPage id="sin-validator">
      <TextTool id="sin-validator" />
    </ToolPage>
  ),
});
