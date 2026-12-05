import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/webp-to-jpg")({
  component: () => (
    <ToolPage id="webp-to-jpg">
      <ImageConverter defaultFormat="image/jpeg" intro="Choose one or more WebP images to convert to JPG." />
    </ToolPage>
  ),
});
