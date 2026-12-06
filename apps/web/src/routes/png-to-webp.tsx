import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/png-to-webp")({
  component: () => (
    <ToolPage id="png-to-webp">
      <ImageConverter defaultFormat="image/webp" intro="Choose one or more PNG images." />
    </ToolPage>
  ),
});
