import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/extract-urls")({
  component: () => (
    <ToolPage id="extract-urls">
      <TextTool id="extract-urls" />
    </ToolPage>
  ),
});
