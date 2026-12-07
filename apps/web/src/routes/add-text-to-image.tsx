import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/add-text-to-image")({
  component: () => (
    <ToolPage id="add-text-to-image">
      <ImageEffect effect="add-text-to-image" />
    </ToolPage>
  ),
});
