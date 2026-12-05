import { createFileRoute } from "@tanstack/react-router";
import EmiCalculator from "@platform/finance-tools/emi";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/emi-calculator")({
  component: () => (
    <ToolPage id="emi-calculator">
      <EmiCalculator />
    </ToolPage>
  ),
});
