import { createFileRoute } from "@tanstack/react-router";
import ImageInspect from "@platform/image-tools/inspect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/image-color-palette")({
  component: () => (
    <ToolPage id="image-color-palette">
      <ImageInspect mode="palette" />
    </ToolPage>
  ),
});
