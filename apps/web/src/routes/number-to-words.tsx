import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/number-to-words")({
  component: () => (
    <ToolPage id="number-to-words">
      <TextTool id="number-to-words" />
    </ToolPage>
  ),
});
