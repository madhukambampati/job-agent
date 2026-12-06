import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/remove-accents")({
  component: () => (
    <ToolPage id="remove-accents">
      <TextTool id="remove-accents" />
    </ToolPage>
  ),
});
