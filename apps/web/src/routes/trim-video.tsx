import { createFileRoute } from "@tanstack/react-router";
import QuickVideoTool from "@platform/video/quick";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/trim-video")({
  component: () => (
    <ToolPage id="trim-video">
      <QuickVideoTool mode="trim" />
    </ToolPage>
  ),
});
