import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/tiff-to-jpg")({
  component: () => (
    <ToolPage id="tiff-to-jpg">
      <ImageConverter defaultFormat="image/jpeg" intro="Choose one or more TIFF images. JPG has no transparency: transparent areas are filled with the background colour you choose." />
    </ToolPage>
  ),
});
