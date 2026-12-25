import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/ascii-table")({
  component: () => (
    <ToolPage id="ascii-table">
      <TextTool id="ascii-table" />
    </ToolPage>
  ),
});
