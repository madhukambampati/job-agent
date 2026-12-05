import { createFileRoute } from "@tanstack/react-router";
import GpaCalculator from "@platform/student-tools/gpa";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/gpa-calculator")({
  component: () => (
    <ToolPage id="gpa-calculator">
      <GpaCalculator />
    </ToolPage>
  ),
});
