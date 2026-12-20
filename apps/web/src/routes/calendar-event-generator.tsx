import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/everyday-tools/calendar-event-generator";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/calendar-event-generator")({
  component: () => <ToolPage id="calendar-event-generator"><Tool /></ToolPage>,
});
