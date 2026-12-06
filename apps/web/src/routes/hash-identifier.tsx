import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/hash-identifier")({
  component: () => (
    <ToolPage id="hash-identifier">
      <TextTool id="hash-identifier" />
    </ToolPage>
  ),
});
