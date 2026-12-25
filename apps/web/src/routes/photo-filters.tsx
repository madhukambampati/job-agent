import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/photo-filters")({
  component: () => <ToolPage id="photo-filters"><ImageEffect effect="photo-filters" /></ToolPage>,
});
