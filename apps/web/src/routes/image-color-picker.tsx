import { createFileRoute } from "@tanstack/react-router";
import ImageInspect from "@platform/image-tools/inspect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/image-color-picker")({
  component: () => (
    <ToolPage id="image-color-picker">
      <ImageInspect mode="picker" />
    </ToolPage>
  ),
});
