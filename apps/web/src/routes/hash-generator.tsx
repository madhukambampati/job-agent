import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/hash-generator")({
  component: () => (
    <ToolPage id="hash-generator">
      <TextTool id="hash-generator" />
    </ToolPage>
  ),
});
