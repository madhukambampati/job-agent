import { createFileRoute } from "@tanstack/react-router";
import PdfWatermark from "@platform/pdf-tools/watermark-remover";
import { ToolPage } from "@/lib/ToolPage";
export const Route = createFileRoute("/pdf-watermark-remover")({
  component: () => <ToolPage id="pdf-watermark-remover"><PdfWatermark /></ToolPage>,
});
