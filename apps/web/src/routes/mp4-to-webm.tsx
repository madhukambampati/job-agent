import { createFileRoute } from "@tanstack/react-router";
import QuickVideoTool from "@platform/video/quick";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/mp4-to-webm")({
  component: () => (
    <ToolPage id="mp4-to-webm">
      <QuickVideoTool mode="convert" to="webm" />
    </ToolPage>
  ),
});
