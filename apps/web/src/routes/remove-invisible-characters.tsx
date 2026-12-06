import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/remove-invisible-characters")({
  component: () => (
    <ToolPage id="remove-invisible-characters">
      <TextTool id="remove-invisible-characters" />
    </ToolPage>
  ),
});
