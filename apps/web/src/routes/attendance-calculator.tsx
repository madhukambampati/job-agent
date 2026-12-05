import { createFileRoute } from "@tanstack/react-router";
import AttendanceCalculator from "@platform/student-tools/attendance";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/attendance-calculator")({
  component: () => (
    <ToolPage id="attendance-calculator">
      <AttendanceCalculator />
    </ToolPage>
  ),
});
