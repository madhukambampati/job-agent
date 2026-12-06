import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/query-string-converter")({
  component: () => (
    <ToolPage id="query-string-converter">
      <TextTool id="query-string-converter" />
    </ToolPage>
  ),
});
