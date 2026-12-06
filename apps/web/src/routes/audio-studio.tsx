import { createFileRoute } from "@tanstack/react-router";
import AudioStudio from "@platform/media/audio-studio";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/audio-studio")({
  component: () => (
    <ToolPage id="audio-studio">
      <AudioStudio />
    </ToolPage>
  ),
});
