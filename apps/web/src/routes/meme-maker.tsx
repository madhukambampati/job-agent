import { createFileRoute } from "@tanstack/react-router";
import ImageEffect from "@platform/image-tools/effect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/meme-maker")({
  component: () => <ToolPage id="meme-maker"><ImageEffect effect="meme-maker" /></ToolPage>,
});
