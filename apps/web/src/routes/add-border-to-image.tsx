import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/add-border-to-image")({
  component: () => (
    <ToolPage id="add-border-to-image">
      <ImageEffect effect="add-border-to-image" />
    </ToolPage>
  ),
});
