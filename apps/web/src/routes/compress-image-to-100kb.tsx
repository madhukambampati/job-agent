import { createFileRoute } from "@tanstack/react-router";
import ImageTargetSize from "@platform/image-tools/target-size";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/compress-image-to-100kb")({
  component: () => (
    <ToolPage id="compress-image-to-100kb">
      <ImageTargetSize defaultMaxKb={100} intro="Choose one or more images. Each is saved as a JPG under 100 KB with the best quality that fits." />
    </ToolPage>
  ),
});
