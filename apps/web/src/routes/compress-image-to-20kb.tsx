import { createFileRoute } from "@tanstack/react-router";
import ImageTargetSize from "@platform/image-tools/target-size";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/compress-image-to-20kb")({
  component: () => (
    <ToolPage id="compress-image-to-20kb">
      <ImageTargetSize defaultMaxKb={20} intro="Choose one or more images. Each is saved as a JPG under 20 KB with the best quality that fits." />
    </ToolPage>
  ),
});
