import { createFileRoute } from "@tanstack/react-router";
import Metronome from "@platform/media/metronome";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/metronome")({
  component: () => <ToolPage id="metronome"><Metronome /></ToolPage>,
});
