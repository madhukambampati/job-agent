import { createFileRoute } from "@tanstack/react-router";
import QuickVideoTool from "@platform/video/quick";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/compress-video")({
  component: () => (
    <ToolPage id="compress-video">
      <QuickVideoTool mode="compress" />
    </ToolPage>
  ),
});
