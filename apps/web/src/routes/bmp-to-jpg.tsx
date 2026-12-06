import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/bmp-to-jpg")({
  component: () => (
    <ToolPage id="bmp-to-jpg">
      <ImageConverter defaultFormat="image/jpeg" intro="Choose one or more BMP images. JPG has no transparency: transparent areas are filled with the background colour you choose." />
    </ToolPage>
  ),
});
