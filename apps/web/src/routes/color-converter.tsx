import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/color-converter")({
  component: () => (
    <ToolPage id="color-converter">
      <TextTool id="color-converter" />
    </ToolPage>
  ),
});
