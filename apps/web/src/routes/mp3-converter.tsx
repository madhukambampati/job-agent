import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/media/audio-converter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/mp3-converter")({
  component: () => (
    <ToolPage id="mp3-converter">
      <Tool to="mp3" />
    </ToolPage>
  ),
});
