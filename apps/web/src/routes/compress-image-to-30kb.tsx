import { createFileRoute } from "@tanstack/react-router";
import ImageTargetSize from "@platform/image-tools/target-size";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/compress-image-to-30kb")({
  component: () => (
    <ToolPage id="compress-image-to-30kb">
      <ImageTargetSize defaultMaxKb={30} intro="Choose one or more images. Each is saved as a JPG under 30 KB with the best quality that fits." />
    </ToolPage>
  ),
});
