import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/unicode-escape")({
  component: () => (
    <ToolPage id="unicode-escape">
      <TextTool id="unicode-escape" />
    </ToolPage>
  ),
});
