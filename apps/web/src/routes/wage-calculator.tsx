import { createFileRoute } from "@tanstack/react-router";
import WageCalculator from "@platform/finance-tools/wage";
import { FinancialTool } from "@/components/FinancialTool";

export const Route = createFileRoute("/wage-calculator")({
  component: () => (
    <FinancialTool id="wage-calculator">
      <WageCalculator />
    </FinancialTool>
  ),
});
