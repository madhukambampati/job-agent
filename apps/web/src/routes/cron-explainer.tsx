import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/cron-explainer")({
  component: () => (
    <ToolPage id="cron-explainer">
      <TextTool id="cron-explainer" />
    </ToolPage>
  ),
});
