import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/extract-emails")({
  component: () => (
    <ToolPage id="extract-emails">
      <TextTool id="extract-emails" />
    </ToolPage>
  ),
});
