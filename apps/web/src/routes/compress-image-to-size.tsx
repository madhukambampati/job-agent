import { createFileRoute } from "@tanstack/react-router";
import ImageTargetSize from "@platform/image-tools/target-size";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/compress-image-to-size")({
  component: () => (
    <ToolPage id="compress-image-to-size">
      <ImageTargetSize />
    </ToolPage>
  ),
});
