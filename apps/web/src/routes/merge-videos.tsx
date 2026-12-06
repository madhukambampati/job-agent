import { createFileRoute } from "@tanstack/react-router";
import QuickVideoTool from "@platform/video/quick";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/merge-videos")({
  component: () => (
    <ToolPage id="merge-videos">
      <QuickVideoTool mode="merge" />
    </ToolPage>
  ),
});
