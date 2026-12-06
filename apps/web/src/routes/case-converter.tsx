import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/case-converter")({
  component: () => (
    <ToolPage id="case-converter">
      <TextTool id="case-converter" />
    </ToolPage>
  ),
});
