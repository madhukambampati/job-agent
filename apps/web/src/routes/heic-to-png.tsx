import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/heic-to-png")({
  component: () => (
    <ToolPage id="heic-to-png">
      <ImageConverter defaultFormat="image/png" intro="Choose one or more HEIC photos. They are converted to lossless PNG in your browser." />
    </ToolPage>
  ),
});
