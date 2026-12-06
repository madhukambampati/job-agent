import { createFileRoute } from "@tanstack/react-router";
import QuickVideoTool from "@platform/video/quick";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/mute-video")({
  component: () => (
    <ToolPage id="mute-video">
      <QuickVideoTool mode="mute" />
    </ToolPage>
  ),
});
