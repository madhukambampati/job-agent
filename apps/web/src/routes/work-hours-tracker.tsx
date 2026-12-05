import { createFileRoute } from "@tanstack/react-router";
import WorkHoursTracker from "@platform/newcomer-hub/hours";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/work-hours-tracker")({
  component: () => (
    <ToolPage id="work-hours-tracker">
      <WorkHoursTracker />
    </ToolPage>
  ),
});
