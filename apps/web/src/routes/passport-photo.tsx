import { createFileRoute } from "@tanstack/react-router";
import PhotoForStandard from "@platform/gov-center/photo";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/passport-photo")({
  component: () => (
    <ToolPage id="passport-photo">
      <PhotoForStandard />
    </ToolPage>
  ),
});
