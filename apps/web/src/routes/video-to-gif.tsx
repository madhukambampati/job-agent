import { createFileRoute } from "@tanstack/react-router";
import QuickVideoTool from "@platform/video/quick";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/video-to-gif")({
  component: () => (
    <ToolPage id="video-to-gif">
      <QuickVideoTool mode="gif" />
    </ToolPage>
  ),
});
