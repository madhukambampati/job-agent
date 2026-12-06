import { createFileRoute } from "@tanstack/react-router";
import QuickVideoTool from "@platform/video/quick";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/rotate-video")({
  component: () => (
    <ToolPage id="rotate-video">
      <QuickVideoTool mode="rotate" />
    </ToolPage>
  ),
});
