import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/heif-to-jpg")({
  component: () => (
    <ToolPage id="heif-to-jpg">
      <ImageConverter defaultFormat="image/jpeg" intro="Choose one or more HEIF images. They are converted to JPG in your browser." />
    </ToolPage>
  ),
});
