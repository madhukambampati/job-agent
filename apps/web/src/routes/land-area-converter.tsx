import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/land-area-converter")({
  component: () => (
    <ToolPage id="land-area-converter">
      <TextTool id="land-area-converter" />
    </ToolPage>
  ),
});
