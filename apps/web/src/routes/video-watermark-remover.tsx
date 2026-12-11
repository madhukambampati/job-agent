import { createFileRoute } from "@tanstack/react-router";
import VideoWatermark from "@platform/video/watermark";
import { ToolPage } from "@/lib/ToolPage";
export const Route = createFileRoute("/video-watermark-remover")({
  component: () => <ToolPage id="video-watermark-remover"><VideoWatermark /></ToolPage>,
});
