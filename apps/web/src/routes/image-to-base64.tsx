import { createFileRoute } from "@tanstack/react-router";
import ImageInspect from "@platform/image-tools/inspect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/image-to-base64")({
  component: () => (
    <ToolPage id="image-to-base64">
      <ImageInspect mode="base64" />
    </ToolPage>
  ),
});
