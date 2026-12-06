import { createFileRoute } from "@tanstack/react-router";
import QuickVideoTool from "@platform/video/quick";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/crop-video")({
  component: () => (
    <ToolPage id="crop-video">
      <QuickVideoTool mode="crop" />
    </ToolPage>
  ),
});
