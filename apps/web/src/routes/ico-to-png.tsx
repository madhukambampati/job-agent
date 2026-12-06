import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/ico-to-png")({
  component: () => (
    <ToolPage id="ico-to-png">
      <ImageConverter defaultFormat="image/png" intro="Choose one or more ICO images." />
    </ToolPage>
  ),
});
