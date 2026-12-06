import { createFileRoute } from "@tanstack/react-router";
import QuickVideoTool from "@platform/video/quick";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/video-to-frames")({
  component: () => (
    <ToolPage id="video-to-frames">
      <QuickVideoTool mode="frames" />
    </ToolPage>
  ),
});
