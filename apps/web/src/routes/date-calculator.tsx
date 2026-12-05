import { createFileRoute } from "@tanstack/react-router";
import DateCalculator from "@platform/everyday-tools/date-calculator";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/date-calculator")({
  component: () => (
    <ToolPage id="date-calculator">
      <DateCalculator />
    </ToolPage>
  ),
});
