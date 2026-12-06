import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/tiff-to-png")({
  component: () => (
    <ToolPage id="tiff-to-png">
      <ImageConverter defaultFormat="image/png" intro="Choose one or more TIFF images." />
    </ToolPage>
  ),
});
