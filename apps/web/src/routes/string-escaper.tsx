import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/string-escaper")({
  component: () => (
    <ToolPage id="string-escaper">
      <TextTool id="string-escaper" />
    </ToolPage>
  ),
});
