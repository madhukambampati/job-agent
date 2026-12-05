import { createFileRoute } from "@tanstack/react-router";
import RotateFlip from "@platform/image-tools/rotate";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/rotate-flip-image")({
  component: () => (
    <ToolPage id="rotate-flip-image">
      <RotateFlip />
    </ToolPage>
  ),
});
