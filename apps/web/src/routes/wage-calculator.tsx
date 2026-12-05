import { createFileRoute } from "@tanstack/react-router";
import WageCalculator from "@platform/finance-tools/wage";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/wage-calculator")({
  component: () => (
    <ToolPage id="wage-calculator">
      <WageCalculator />
    </ToolPage>
  ),
});
