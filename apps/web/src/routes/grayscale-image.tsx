import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/grayscale-image")({
  component: () => (
    <ToolPage id="grayscale-image">
      <ImageEffect effect="grayscale-image" />
    </ToolPage>
  ),
});
