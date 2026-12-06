import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/gcd-lcm-calculator")({
  component: () => (
    <ToolPage id="gcd-lcm-calculator">
      <TextTool id="gcd-lcm-calculator" />
    </ToolPage>
  ),
});
