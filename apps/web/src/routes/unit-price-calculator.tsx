import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/unit-price-calculator")({
  component: () => (
    <ToolPage id="unit-price-calculator">
      <TextTool id="unit-price-calculator" />
    </ToolPage>
  ),
});
