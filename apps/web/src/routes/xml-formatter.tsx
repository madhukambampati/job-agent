import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/xml-formatter")({
  component: () => (
    <ToolPage id="xml-formatter">
      <TextTool id="xml-formatter" />
    </ToolPage>
  ),
});
