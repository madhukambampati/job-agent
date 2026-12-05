import { createFileRoute } from "@tanstack/react-router";
import ImageDimensions from "@platform/image-tools/dimensions";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/image-dimensions-dpi")({
  component: () => (
    <ToolPage id="image-dimensions-dpi">
      <ImageDimensions />
    </ToolPage>
  ),
});
