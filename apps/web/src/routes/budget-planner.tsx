import { createFileRoute } from "@tanstack/react-router";
import BudgetPlanner from "@platform/finance-tools/budget";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/budget-planner")({
  component: () => (
    <ToolPage id="budget-planner">
      <BudgetPlanner />
    </ToolPage>
  ),
});
