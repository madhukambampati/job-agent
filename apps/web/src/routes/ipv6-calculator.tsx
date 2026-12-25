import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/ipv6-calculator")({
  component: () => (
    <ToolPage id="ipv6-calculator">
      <TextTool id="ipv6-calculator" />
    </ToolPage>
  ),
});
