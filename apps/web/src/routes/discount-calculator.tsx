import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/discount-calculator")({
  component: () => (
    <ToolPage id="discount-calculator">
      <TextTool id="discount-calculator" />
    </ToolPage>
  ),
});
