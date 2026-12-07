import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/sharpen-image")({
  component: () => (
    <ToolPage id="sharpen-image">
      <ImageEffect effect="sharpen-image" />
    </ToolPage>
  ),
});
