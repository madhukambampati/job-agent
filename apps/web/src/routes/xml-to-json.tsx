import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/xml-to-json")({
  component: () => (
    <ToolPage id="xml-to-json">
      <TextTool id="xml-to-json" />
    </ToolPage>
  ),
});
