import { createFileRoute } from "@tanstack/react-router";
import QuickVideoTool from "@platform/video/quick";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/video-tools")({
  component: () => (
    <ToolPage id="video-tools">
      <QuickVideoTool />
    </ToolPage>
  ),
});
