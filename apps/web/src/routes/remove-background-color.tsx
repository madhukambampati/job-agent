import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/remove-background-color")({
  component: () => (
    <ToolPage id="remove-background-color">
      <ImageEffect effect="remove-background-color" />
    </ToolPage>
  ),
});
