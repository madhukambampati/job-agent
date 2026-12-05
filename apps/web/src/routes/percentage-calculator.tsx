import { createFileRoute } from "@tanstack/react-router";
import PercentageCalculator from "@platform/everyday-tools/percentage";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/percentage-calculator")({
  component: () => (
    <ToolPage id="percentage-calculator">
      <PercentageCalculator />
    </ToolPage>
  ),
});
