import { createFileRoute } from "@tanstack/react-router";
import EmiCalculator from "@platform/finance-tools/emi";
import { FinancialTool } from "@/components/FinancialTool";

export const Route = createFileRoute("/emi-calculator")({
  component: () => (
    <FinancialTool id="emi-calculator">
      <EmiCalculator />
    </FinancialTool>
  ),
});
