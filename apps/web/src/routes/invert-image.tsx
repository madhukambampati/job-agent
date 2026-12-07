import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/invert-image")({
  component: () => (
    <ToolPage id="invert-image">
      <ImageEffect effect="invert-image" />
    </ToolPage>
  ),
});
