import { createFileRoute } from "@tanstack/react-router";
import SavingsPlanner from "@platform/finance-tools/savings";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/savings-planner")({
  component: () => (
    <ToolPage id="savings-planner">
      <SavingsPlanner />
    </ToolPage>
  ),
});
