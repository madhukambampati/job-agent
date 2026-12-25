import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/freelance-rate-calculator")({
  component: () => (
    <ToolPage id="freelance-rate-calculator">
      <TextTool id="freelance-rate-calculator" />
    </ToolPage>
  ),
});
