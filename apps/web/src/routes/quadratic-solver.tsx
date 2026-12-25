import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/quadratic-solver")({
  component: () => (
    <ToolPage id="quadratic-solver">
      <TextTool id="quadratic-solver" />
    </ToolPage>
  ),
});
