import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/sepia-image")({
  component: () => (
    <ToolPage id="sepia-image">
      <ImageEffect effect="sepia-image" />
    </ToolPage>
  ),
});
