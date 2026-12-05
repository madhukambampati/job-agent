import { createFileRoute } from "@tanstack/react-router";
import ImageResizer from "@platform/image-tools/resizer";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/image-resizer")({
  component: () => (
    <ToolPage id="image-resizer">
      <ImageResizer />
    </ToolPage>
  ),
});
