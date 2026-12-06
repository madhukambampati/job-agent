import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/dice-roller")({
  component: () => (
    <ToolPage id="dice-roller">
      <TextTool id="dice-roller" />
    </ToolPage>
  ),
});
