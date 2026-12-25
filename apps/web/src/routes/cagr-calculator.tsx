import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/cagr-calculator")({
  component: () => (
    <ToolPage id="cagr-calculator">
      <TextTool id="cagr-calculator" />
    </ToolPage>
  ),
});
