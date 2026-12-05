import { createFileRoute } from "@tanstack/react-router";
import InterestCalculator from "@platform/finance-tools/interest";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/interest-calculator")({
  component: () => (
    <ToolPage id="interest-calculator">
      <InterestCalculator />
    </ToolPage>
  ),
});
