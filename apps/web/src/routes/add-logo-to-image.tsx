import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/add-logo-to-image")({
  component: () => <ToolPage id="add-logo-to-image"><ImageEffect effect="add-logo-to-image" /></ToolPage>,
});
