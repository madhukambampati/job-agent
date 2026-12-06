import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/gif-to-png")({
  component: () => (
    <ToolPage id="gif-to-png">
      <ImageConverter defaultFormat="image/png" intro="Choose one or more GIF images. Only the first frame of an animated GIF is converted." />
    </ToolPage>
  ),
});
