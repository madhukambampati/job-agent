import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/square-image")({
  component: () => (
    <ToolPage id="square-image">
      <ImageEffect effect="square-image" />
    </ToolPage>
  ),
});
