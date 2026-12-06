import { createFileRoute } from "@tanstack/react-router";
import AudioConverter from "@platform/media/audio-converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/audio-converter")({
  component: () => (
    <ToolPage id="audio-converter">
      <AudioConverter />
    </ToolPage>
  ),
});
