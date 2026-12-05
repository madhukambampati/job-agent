import { createFileRoute } from "@tanstack/react-router";
import ImageMetadata from "@platform/image-tools/metadata";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/image-metadata")({
  component: () => (
    <ToolPage id="image-metadata">
      <ImageMetadata />
    </ToolPage>
  ),
});
