import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/random-number-generator")({
  component: () => (
    <ToolPage id="random-number-generator">
      <TextTool id="random-number-generator" />
    </ToolPage>
  ),
});
