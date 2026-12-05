import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/svg-to-png")({
  component: () => (
    <ToolPage id="svg-to-png">
      <ImageConverter defaultFormat="image/png" intro="Choose one or more SVG drawings. They are drawn as PNG images; pick a larger size for sharper results." />
    </ToolPage>
  ),
});
