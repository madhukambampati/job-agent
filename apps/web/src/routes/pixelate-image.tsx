import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pixelate-image")({
  component: () => (
    <ToolPage id="pixelate-image">
      <ImageEffect effect="pixelate-image" />
    </ToolPage>
  ),
});
