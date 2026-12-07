import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/round-image-corners")({
  component: () => (
    <ToolPage id="round-image-corners">
      <ImageEffect effect="round-image-corners" />
    </ToolPage>
  ),
});
