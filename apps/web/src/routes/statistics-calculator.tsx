import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/statistics-calculator")({
  component: () => (
    <ToolPage id="statistics-calculator">
      <TextTool id="statistics-calculator" />
    </ToolPage>
  ),
});
