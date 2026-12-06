import { createFileRoute } from "@tanstack/react-router";
import ImageTargetSize from "@platform/image-tools/target-size";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/compress-image-to-300kb")({
  component: () => (
    <ToolPage id="compress-image-to-300kb">
      <ImageTargetSize defaultMaxKb={300} intro="Choose one or more images. Each is saved as a JPG under 300 KB with the best quality that fits." />
    </ToolPage>
  ),
});
