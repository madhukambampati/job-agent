import { createFileRoute } from "@tanstack/react-router";
import QuickVideoTool from "@platform/video/quick";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/extract-audio-from-video")({
  component: () => (
    <ToolPage id="extract-audio-from-video">
      <QuickVideoTool mode="audio" />
    </ToolPage>
  ),
});
