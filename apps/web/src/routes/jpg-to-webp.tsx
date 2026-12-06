import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/jpg-to-webp")({
  component: () => (
    <ToolPage id="jpg-to-webp">
      <ImageConverter defaultFormat="image/webp" intro="Choose one or more JPG images." />
    </ToolPage>
  ),
});
