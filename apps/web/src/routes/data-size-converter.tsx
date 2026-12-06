import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/data-size-converter")({
  component: () => (
    <ToolPage id="data-size-converter">
      <TextTool id="data-size-converter" />
    </ToolPage>
  ),
});
