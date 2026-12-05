import { createFileRoute } from "@tanstack/react-router";
import PhotoStudio from "@platform/studios/photo";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/photo-studio")({
  component: () => (
    <ToolPage id="photo-studio">
      <PhotoStudio />
    </ToolPage>
  ),
});
