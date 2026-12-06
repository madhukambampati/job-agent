import { createFileRoute } from "@tanstack/react-router";
import QuickVideoTool from "@platform/video/quick";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/split-video")({
  component: () => (
    <ToolPage id="split-video">
      <QuickVideoTool mode="split" />
    </ToolPage>
  ),
});
