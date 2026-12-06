import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/jpg-to-tiff")({
  component: () => (
    <ToolPage id="jpg-to-tiff">
      <ImageConverter defaultFormat="image/tiff" intro="Choose one or more JPG images." />
    </ToolPage>
  ),
});
