import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/image-converter")({
  component: () => (
    <ToolPage id="image-converter">
      <ImageConverter />
    </ToolPage>
  ),
});
