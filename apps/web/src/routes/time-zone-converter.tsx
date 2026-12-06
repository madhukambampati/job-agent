import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/time-zone-converter")({
  component: () => (
    <ToolPage id="time-zone-converter">
      <TextTool id="time-zone-converter" />
    </ToolPage>
  ),
});
