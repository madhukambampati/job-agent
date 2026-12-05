import { createFileRoute } from "@tanstack/react-router";
import SettlementPlanner from "@platform/newcomer-hub/planner";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/settlement-planner")({
  component: () => (
    <ToolPage id="settlement-planner">
      <SettlementPlanner />
    </ToolPage>
  ),
});
