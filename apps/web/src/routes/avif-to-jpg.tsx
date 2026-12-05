import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/avif-to-jpg")({
  component: () => (
    <ToolPage id="avif-to-jpg">
      <ImageConverter defaultFormat="image/jpeg" intro="Choose one or more AVIF images to convert to JPG." />
    </ToolPage>
  ),
});
