import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/remove-punctuation")({
  component: () => (
    <ToolPage id="remove-punctuation">
      <TextTool id="remove-punctuation" />
    </ToolPage>
  ),
});
