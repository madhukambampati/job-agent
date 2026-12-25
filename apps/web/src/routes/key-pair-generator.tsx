import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/key-pair-generator")({
  component: () => (
    <ToolPage id="key-pair-generator">
      <TextTool id="key-pair-generator" />
    </ToolPage>
  ),
});
