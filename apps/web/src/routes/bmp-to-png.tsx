import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/bmp-to-png")({
  component: () => (
    <ToolPage id="bmp-to-png">
      <ImageConverter defaultFormat="image/png" intro="Choose one or more BMP images." />
    </ToolPage>
  ),
});
