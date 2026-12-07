import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/favicon-generator")({
  component: () => (
    <ToolPage id="favicon-generator">
      <ImageEffect effect="favicon-generator" />
    </ToolPage>
  ),
});
