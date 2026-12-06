import { createFileRoute } from "@tanstack/react-router";
import VideoStudio from "@platform/video/studio";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/video-studio")({
  component: () => (
    <ToolPage id="video-studio">
      <VideoStudio />
    </ToolPage>
  ),
});
