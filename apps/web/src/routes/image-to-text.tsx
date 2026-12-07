import { createFileRoute } from "@tanstack/react-router";
import ImageOcr from "@platform/private-ai/image-ocr";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/image-to-text")({
  component: () => (
    <ToolPage id="image-to-text">
      <ImageOcr />
    </ToolPage>
  ),
});
