import { createFileRoute } from "@tanstack/react-router";
import ToneGenerator from "@platform/media/tone-generator";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/tone-generator")({
  component: () => <ToolPage id="tone-generator"><ToneGenerator mode="tone" /></ToolPage>,
});
