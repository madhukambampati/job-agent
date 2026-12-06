import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/uuid-generator")({
  component: () => (
    <ToolPage id="uuid-generator">
      <TextTool id="uuid-generator" />
    </ToolPage>
  ),
});
