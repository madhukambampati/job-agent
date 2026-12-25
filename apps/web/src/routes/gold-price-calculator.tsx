import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/gold-price-calculator")({
  component: () => (
    <ToolPage id="gold-price-calculator">
      <TextTool id="gold-price-calculator" />
    </ToolPage>
  ),
});
