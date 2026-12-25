import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/sip-calculator")({
  component: () => (
    <ToolPage id="sip-calculator">
      <TextTool id="sip-calculator" />
    </ToolPage>
  ),
});
