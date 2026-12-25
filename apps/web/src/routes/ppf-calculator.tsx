import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/ppf-calculator")({
  component: () => (
    <ToolPage id="ppf-calculator">
      <TextTool id="ppf-calculator" />
    </ToolPage>
  ),
});
