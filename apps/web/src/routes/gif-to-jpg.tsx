import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/gif-to-jpg")({
  component: () => (
    <ToolPage id="gif-to-jpg">
      <ImageConverter defaultFormat="image/jpeg" intro="Choose one or more GIF images. JPG has no transparency: transparent areas are filled with the background colour you choose. Only the first frame of an animated GIF is converted." />
    </ToolPage>
  ),
});
