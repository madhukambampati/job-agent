import { createFileRoute } from "@tanstack/react-router";
import ImageTargetSize from "@platform/image-tools/target-size";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/compress-image-to-500kb")({
  component: () => (
    <ToolPage id="compress-image-to-500kb">
      <ImageTargetSize defaultMaxKb={500} intro="Choose one or more images. Each is saved as a JPG under 500 KB with the best quality that fits." />
    </ToolPage>
  ),
});
