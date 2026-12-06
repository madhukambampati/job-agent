import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/nato-alphabet")({
  component: () => (
    <ToolPage id="nato-alphabet">
      <TextTool id="nato-alphabet" />
    </ToolPage>
  ),
});
