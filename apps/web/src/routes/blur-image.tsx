import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/blur-image")({
  component: () => (
    <ToolPage id="blur-image">
      <ImageEffect effect="blur-image" />
    </ToolPage>
  ),
});
