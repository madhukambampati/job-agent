import { createFileRoute } from "@tanstack/react-router";
import CountdownTimer from "@platform/everyday-tools/countdown-timer";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/countdown-timer")({
  component: () => <ToolPage id="countdown-timer"><CountdownTimer /></ToolPage>,
});
