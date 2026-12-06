import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/isbn-validator")({
  component: () => (
    <ToolPage id="isbn-validator">
      <TextTool id="isbn-validator" />
    </ToolPage>
  ),
});
