import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/json-to-xml")({
  component: () => (
    <ToolPage id="json-to-xml">
      <TextTool id="json-to-xml" />
    </ToolPage>
  ),
});
