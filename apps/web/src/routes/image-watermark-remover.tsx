import { createFileRoute } from "@tanstack/react-router";
import ImageWatermark from "@platform/image-tools/watermark";
import { ToolPage } from "@/lib/ToolPage";
export const Route = createFileRoute("/image-watermark-remover")({
  component: () => <ToolPage id="image-watermark-remover"><ImageWatermark /></ToolPage>,
});
