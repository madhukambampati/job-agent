import { createFileRoute } from "@tanstack/react-router";
import InterestCalculator from "@platform/finance-tools/interest";
import { FinancialTool } from "@/components/FinancialTool";

export const Route = createFileRoute("/interest-calculator")({
  component: () => (
    <FinancialTool id="interest-calculator">
      <InterestCalculator />
    </FinancialTool>
  ),
});
