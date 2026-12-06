import { createFileRoute } from "@tanstack/react-router";
import QuickVideoTool from "@platform/video/quick";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/mov-to-mp4")({
  component: () => (
    <ToolPage id="mov-to-mp4">
      <QuickVideoTool mode="convert" to="mp4" />
    </ToolPage>
  ),
});
