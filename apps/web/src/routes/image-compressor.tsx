import { createFileRoute } from "@tanstack/react-router";
import ImageCompressor from "@platform/image-tools/compressor";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/image-compressor")({
  component: () => (
    <ToolPage id="image-compressor">
      <ImageCompressor />
    </ToolPage>
  ),
});
