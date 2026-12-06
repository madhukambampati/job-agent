import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/find-and-replace")({
  component: () => (
    <ToolPage id="find-and-replace">
      <TextTool id="find-and-replace" />
    </ToolPage>
  ),
});
