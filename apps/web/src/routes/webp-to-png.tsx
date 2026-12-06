import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/webp-to-png")({
  component: () => (
    <ToolPage id="webp-to-png">
      <ImageConverter defaultFormat="image/png" intro="Choose one or more WebP images." />
    </ToolPage>
  ),
});
