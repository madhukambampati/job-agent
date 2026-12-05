import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/heic-to-jpg")({
  component: () => (
    <ToolPage id="heic-to-jpg">
      <ImageConverter defaultFormat="image/jpeg" intro="Choose one or more HEIC photos (the format iPhones use by default). They are converted to JPG in your browser." />
    </ToolPage>
  ),
});
