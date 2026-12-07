import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/adjust-image")({
  component: () => (
    <ToolPage id="adjust-image">
      <ImageEffect effect="adjust-image" />
    </ToolPage>
  ),
});
