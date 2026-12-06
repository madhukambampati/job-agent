import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/gst-calculator")({
  component: () => (
    <ToolPage id="gst-calculator">
      <TextTool id="gst-calculator" />
    </ToolPage>
  ),
});
