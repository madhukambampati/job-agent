import { createFileRoute } from "@tanstack/react-router";
import ImageCropper from "@platform/image-tools/cropper";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/image-cropper")({
  component: () => (
    <ToolPage id="image-cropper">
      <ImageCropper />
    </ToolPage>
  ),
});
