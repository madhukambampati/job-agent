import { createFileRoute } from "@tanstack/react-router";
import GradeCalculator from "@platform/student-tools/grade";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/grade-calculator")({
  component: () => (
    <ToolPage id="grade-calculator">
      <GradeCalculator />
    </ToolPage>
  ),
});
