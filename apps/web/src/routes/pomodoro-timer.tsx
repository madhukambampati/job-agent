import { createFileRoute } from "@tanstack/react-router";
import PomodoroTimer from "@platform/student-tools/pomodoro";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pomodoro-timer")({
  component: () => (
    <ToolPage id="pomodoro-timer">
      <PomodoroTimer />
    </ToolPage>
  ),
});
