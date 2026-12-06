import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/random-token-generator")({
  component: () => (
    <ToolPage id="random-token-generator">
      <TextTool id="random-token-generator" />
    </ToolPage>
  ),
});
