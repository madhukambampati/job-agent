import { createFileRoute } from "@tanstack/react-router";
import BudgetPlanner from "@platform/finance-tools/budget";
import { FinancialTool } from "@/components/FinancialTool";

export const Route = createFileRoute("/budget-planner")({
  component: () => (
    <FinancialTool id="budget-planner">
      <BudgetPlanner />
    </FinancialTool>
  ),
});
