import { createFileRoute } from "@tanstack/react-router";
import VoiceRecorder from "@platform/media/voice-recorder";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/voice-recorder")({
  component: () => (
    <ToolPage id="voice-recorder">
      <VoiceRecorder />
    </ToolPage>
  ),
});
