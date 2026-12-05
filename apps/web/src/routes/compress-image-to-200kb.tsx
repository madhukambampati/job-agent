import { createFileRoute } from "@tanstack/react-router";
import ImageTargetSize from "@platform/image-tools/target-size";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/compress-image-to-200kb")({
  component: () => (
    <ToolPage id="compress-image-to-200kb">
      <ImageTargetSize defaultMaxKb={200} intro="Choose one or more images. Each is saved as a JPG under 200 KB with the best quality that fits." />
    </ToolPage>
  ),
});
