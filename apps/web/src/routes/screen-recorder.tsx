import { createFileRoute } from "@tanstack/react-router";
import ScreenRecorder from "@platform/media/screen-recorder";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/screen-recorder")({
  component: () => (
    <ToolPage id="screen-recorder">
      <ScreenRecorder />
    </ToolPage>
  ),
});
