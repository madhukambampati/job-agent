import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/split-image-grid")({
  component: () => (
    <ToolPage id="split-image-grid">
      <ImageEffect effect="split-image-grid" />
    </ToolPage>
  ),
});
