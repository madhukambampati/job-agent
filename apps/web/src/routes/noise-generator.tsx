import { createFileRoute } from "@tanstack/react-router";
import ToneGenerator from "@platform/media/tone-generator";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/noise-generator")({
  component: () => <ToolPage id="noise-generator"><ToneGenerator mode="noise" /></ToolPage>,
});
