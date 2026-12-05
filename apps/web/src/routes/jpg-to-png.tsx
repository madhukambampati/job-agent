import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/jpg-to-png")({
  component: () => (
    <ToolPage id="jpg-to-png">
      <ImageConverter defaultFormat="image/png" intro="Choose one or more JPG images. PNG is lossless, so the result keeps exactly what the JPG shows, but the file is usually larger." />
    </ToolPage>
  ),
});
