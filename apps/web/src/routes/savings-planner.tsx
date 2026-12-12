import { createFileRoute } from "@tanstack/react-router";
import SavingsPlanner from "@platform/finance-tools/savings";
import { FinancialTool } from "@/components/FinancialTool";

export const Route = createFileRoute("/savings-planner")({
  component: () => (
    <FinancialTool id="savings-planner">
      <SavingsPlanner />
    </FinancialTool>
  ),
});
