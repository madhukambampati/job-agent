import { createFileRoute } from "@tanstack/react-router";
import QuickVideoTool from "@platform/video/quick";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/resize-video")({
  component: () => (
    <ToolPage id="resize-video">
      <QuickVideoTool mode="resize" />
    </ToolPage>
  ),
});
