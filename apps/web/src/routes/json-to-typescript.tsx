import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/json-to-typescript")({
  component: () => (
    <ToolPage id="json-to-typescript">
      <TextTool id="json-to-typescript" />
    </ToolPage>
  ),
});
