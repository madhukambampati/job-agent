import { createFileRoute } from "@tanstack/react-router";
import ImageTargetSize from "@platform/image-tools/target-size";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/compress-image-to-150kb")({
  component: () => (
    <ToolPage id="compress-image-to-150kb">
      <ImageTargetSize defaultMaxKb={150} intro="Choose one or more images. Each is saved as a JPG under 150 KB with the best quality that fits." />
    </ToolPage>
  ),
});
