import { createFileRoute } from "@tanstack/react-router";
import Stopwatch from "@platform/everyday-tools/stopwatch";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/stopwatch")({
  component: () => <ToolPage id="stopwatch"><Stopwatch /></ToolPage>,
});
