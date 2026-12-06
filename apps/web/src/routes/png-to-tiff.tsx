import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/png-to-tiff")({
  component: () => (
    <ToolPage id="png-to-tiff">
      <ImageConverter defaultFormat="image/tiff" intro="Choose one or more PNG images." />
    </ToolPage>
  ),
});
