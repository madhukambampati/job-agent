import { createFileRoute } from "@tanstack/react-router";
import ImageConverter from "@platform/image-tools/converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/png-to-jpg")({
  component: () => (
    <ToolPage id="png-to-jpg">
      <ImageConverter defaultFormat="image/jpeg" intro="Choose one or more PNG images. JPG has no transparency: transparent areas are filled with the background colour you choose." />
    </ToolPage>
  ),
});
